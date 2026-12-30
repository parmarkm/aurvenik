import { approveRecipe, payReviewed, reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { catalog } from '../../shared/catalog'
import type { Checkout } from '../../shared/contracts'
import { menuEditSchema, type MenuEdit } from '../../shared/products'
import { openStore } from './index'

const bun = { barcode: '01234567', stockMode: 'made-to-order' as const, name: 'Masala Bun', price: 4575, category: 'Snacks', active: true }
const coffee = { ...catalog[0], active: true }

function edit(product: MenuEdit['product'], revision = 0): MenuEdit {
  return { operationId: randomUUID(), revision, product }
}

function order(productId: string, menuRevision?: number): Checkout {
  return { operationId: randomUUID(), menuRevision, service: 'Dine in', items: [{ productId, quantity: 2 }] }
}

async function prepareBun(store: Awaited<ReturnType<typeof openStore>>, productId: string, menuRevision: number) {
  await store.recipes.save({
    productId, menuRevision, revision: 0, operationId: randomUUID(),
    change: { action: 'create', ingredients: [{ name: 'Wheat flour', grams: 50 }], yieldUnits: 1 },
  })
  await store.materials.receive({ name: 'Wheat flour', quantity: 100, kind: 'ingredient', operationId: randomUUID() }, 'owner')
  await approveRecipe(store, productId)
}

async function scratchStore() {
  const store = await openStore()
  onTestFinished(() => store.close())
  return store
}

test.each([
  { price: 0 }, { price: -1 }, { price: 1.25 }, { price: 10_000_000 },
  { name: '  ' }, { name: 'x'.repeat(65) }, { name: 'one\ntwo' }, { name: 'a\u0000b' },
  { category: '' }, { category: ' All   ITEMS ' }, { category: 'x'.repeat(33) }, { active: 'yes' },
  { id: '' }, { extra: true },
])('reject invalid menu fields %j', fields => {
  expect(menuEditSchema.safeParse({ ...edit(bun), product: { ...bun, ...fields } }).success).toBe(false)
})

test('new items without barcodes keep one ID across concurrent retries and can be sold by that ID', async () => {
  const store = await scratchStore()
  const request = edit({ ...bun, barcode: undefined, name: ' Masala   Bun ' })
  const [first, retry] = await Promise.all([store.menu.save(request), store.menu.save(request)])
  expect(retry).toEqual(first)
  expect(first.revision).toBe(1)
  expect(first.products).toHaveLength(catalog.length + 1)
  const item = first.products.at(-1)!
  expect(item).toEqual({ ...bun, barcode: undefined, id: expect.any(String) })
  expect(item).not.toHaveProperty('barcode')
  await prepareBun(store, item.id, 1)
  expect(await payReviewed(store, order(item.id, 1))).toMatchObject({
    total: 9150, lines: [{ productId: item.id, name: bun.name, price: 4575, quantity: 2 }],
  })
  const altered = { ...request, product: { ...request.product, price: 5000 } }
  await expect(store.menu.save(altered)).rejects.toMatchObject({ statusCode: 409 })
  expect(await store.menu.read()).toEqual(first)
})

test('only one of two different edits against the same revision is committed', async () => {
  const { menu } = await scratchStore()
  const requests = [edit(bun), edit({ ...coffee, price: 15000 })]
  const outcomes = await Promise.allSettled(requests.map(menu.save))
  expect(outcomes.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1)
  expect(outcomes.find(outcome => outcome.status === 'rejected')?.reason).toMatchObject({ statusCode: 409 })
  expect((await menu.read()).revision).toBe(1)
})

test('unchanged targets keep the revision, yet their ID cannot be reused for a new action', async () => {
  const { menu } = await scratchStore()
  const first = await menu.read()
  expect(first).toEqual({ revision: 0, products: catalog.map(item => ({ ...item, active: true })) })
  const request = edit(coffee)
  expect(await menu.save(request)).toEqual(first)
  expect(await menu.save(edit(coffee))).toEqual(first)
  await expect(menu.save({ ...request, product: bun })).rejects.toMatchObject({ statusCode: 409 })
})

test('a failed edit leaves the menu and operation ID available for correction', async () => {
  const { menu } = await scratchStore()
  const archived = await menu.save(edit({ ...coffee, active: false }))
  const request = edit(bun, archived.revision)
  for (const [product, statusCode] of [
    [{ ...bun, id: 'unknown' }, 400],
    [{ ...bun, category: 'drinks' }, 400],
    [{ ...bun, name: ' cAPpuccino ' }, 409],
    [{ ...bun, name: 'sourdough  loaf' }, 409],
    [{ ...bun, price: 0 }, 400],
  ] as const) {
    await expect(menu.save({ ...request, product })).rejects.toMatchObject({ statusCode })
  }
  expect(await menu.read()).toEqual(archived)
  expect((await menu.save(request)).revision).toBe(2)
})

test('checkout checks prices and availability after resolving prior receipts', async () => {
  const store = await scratchStore()
  await stockCoffee(store, 6)
  const { menu, checkout, today } = store
  const original = await reviewed(store, order(coffee.id))
  const paid = await checkout(original)
  const renamed = { ...coffee, name: 'Large Cappuccino', price: 17050 }
  await menu.save(edit(renamed))
  const stale = order(coffee.id, 0)
  await expect(checkout(stale)).rejects.toMatchObject({ statusCode: 412 })
  await expect(checkout(order(coffee.id))).rejects.toMatchObject({ statusCode: 412 })
  const current = await reviewed(store, { ...stale, menuRevision: 1 })
  const newSale = await checkout(current)
  expect(newSale).toMatchObject({ total: 34100, lines: [{ name: renamed.name, price: renamed.price }] })
  await menu.save(edit({ ...renamed, active: false }, 1))
  await expect(checkout(order(coffee.id, 2))).rejects.toMatchObject({ statusCode: 412 })
  expect(await checkout(original)).toEqual(paid)
  expect(await checkout(current)).toEqual(newSale)
  await expect(checkout({ ...current, menuRevision: 2 })).rejects.toMatchObject({ statusCode: 409 })
  expect(await today()).toMatchObject({ count: 2, total: 58100, sales: [newSale, paid] })
  await menu.save(edit(renamed, 2))
  expect((await payReviewed(store, order(coffee.id, 3))).total).toBe(34100)
})

test('restart restores both the current menu and earlier command results', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-menu-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const request = edit(bun)
  const first = await openStore(dir)
  const saved = await first.menu.save(request)
  const product = saved.products.at(-1)!
  const updated = await first.menu.save(edit({ ...product, price: 5000 }, 1))
  const latest = await first.menu.save(edit({ ...bun, barcode: '01234568', name: 'Chilli Bun' }, 2))
  await first.close()

  const reopened = await openStore(dir)
  try {
    expect(await reopened.menu.save(request)).toEqual(saved)
    expect(await reopened.menu.read()).toEqual(latest)
    await prepareBun(reopened, product.id, 3)
    expect((await payReviewed(reopened, order(product.id, 3))).total).toBe(10000)
    expect(updated.products.at(-1)?.id).toBe(product.id)
  } finally {
    await reopened.close()
  }
}, 30000)
