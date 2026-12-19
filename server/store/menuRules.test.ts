import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { MenuEdit, MenuProduct } from '../../shared/products'
import { openStore } from './index'
import { preparePracticeStock } from './practiceStock'

const day = '2026-12-16'

async function shop() {
  const store = await openStore(undefined, () => new Date(day + 'T09:00:00Z'))
  onTestFinished(() => store.close())
  return store
}

function edit(product: MenuEdit['product'], revision = 0) {
  return { product, revision, operationId: randomUUID() }
}

test('a product without a barcode can be restored with a stock rule', async () => {
  const { menu } = await shop()
  const fresh = await menu.read()
  const item = fresh.products[0]
  await expect(menu.save(edit({ ...item, stockMode: undefined }))).rejects.toThrow('stock rule')
  expect(await menu.read()).toEqual(fresh)
  const archived = await menu.save(edit({ ...item, active: false, barcode: undefined }))
  const target = { ...archived.products[0], active: true }
  await expect(menu.save(edit({ ...target, stockMode: undefined }, 1))).rejects.toThrow('stock rule')
  const restored = await menu.save(edit(target, 1))
  expect(restored.products[0]).toEqual(target)
  expect(restored.products[0]).not.toHaveProperty('barcode')
})

test('a first batch locks its rule including at zero and through archival', async () => {
  const { menu, batches } = await shop()
  const item = (await menu.read()).products[1]
  await batches.save({
    operationId: randomUUID(), productId: item.id, quantity: 2, days: 1,
    manufactured: day, menuRevision: 0, recipeRevision: 1,
  })
  const changed = { ...item, stockMode: 'made-to-order' as const }
  await expect(menu.save(edit(changed))).rejects.toMatchObject({ statusCode: 409 })
  await menu.save(edit({ ...item, active: false }))
  await expect(menu.save(edit(changed, 1))).rejects.toMatchObject({ statusCode: 409 })
  await menu.save(edit(item, 1))
  expect((await menu.read()).products[1]).toEqual(item)
})

test('supplier lots cannot become bakery output or be received again as a bakery transfer', async () => {
  const { menu, purchases, batches } = await shop()
  const item: MenuProduct = { ...(await menu.read()).products[1], stockMode: 'purchased' }
  await menu.save(edit(item))
  const common = { operationId: randomUUID(), productId: item.id, quantity: 2, manufactured: day, menuRevision: 1 }
  await expect(batches.save({ ...common, recipeRevision: 1, days: 2 })).rejects.toThrow('Bakery batch')
  const { number } = await purchases.receive({ ...common, lot: 'B12', expiry: day }, 'barista')
  await expect(menu.save(edit({ ...item, stockMode: 'made-to-order' }, 1))).rejects.toMatchObject({ statusCode: 409 })
  await expect(batches.receive(number, { quantity: 2, operationId: common.operationId })).rejects.toThrow('already at the outlet')
  await expect(batches.dispatch(number, { quantity: 1, operationId: randomUUID() })).rejects.toThrow('already at the outlet')
  await expect(batches.complete(number, 2)).rejects.toThrow('Purchased lots')
})

test('starting the practice counter again never replenishes sold bread', async () => {
  const store = await shop()
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await preparePracticeStock(store)
  const inventory = await store.inventory.read()
  expect(inventory.balances.find(row => row.name === 'Wheat flour')).toMatchObject({
    received: 6_000, used: 6_000, available: 0,
  })
  const items = [{ productId: 'bread', quantity: 1 }]
  const orderId = randomUUID()
  await store.stock.reserve({ orderId, command: randomUUID(), items })
  await store.checkout({ operationId: orderId, service: 'Takeaway', items })
  await preparePracticeStock(store)
  expect((await store.batches.read()).plans).toHaveLength(1)
  expect((await store.stock.read()).bread.outlet).toBe(11)
  expect(await store.inventory.read()).toEqual(inventory)
})
