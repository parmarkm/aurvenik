import { reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { Held } from '../../shared/holds'
import { StockError } from '../../shared/stock'
import { receiveBreadIngredients } from '../../tests/bakery-store'
import { openStore } from './index'
import { preparePracticeStock } from './practiceStock'

const day = '2026-12-16'
const clock = () => new Date(day + 'T09:00:00Z')
const bread = { productId: 'bread', quantity: 1 }
const coffee = { productId: 'coffee', quantity: 1 }
type Store = Awaited<ReturnType<typeof openStore>>

async function upgrade(held: Held) {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-legacy-stock-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const client = new PGlite(dir)
  try {
    await client.exec(`CREATE TABLE counter_holds (
      operation_id text PRIMARY KEY, sequence serial NOT NULL, fingerprint text NOT NULL,
      state text NOT NULL, active_label text UNIQUE, held jsonb
    )`)
    await client.query(`INSERT INTO counter_holds(operation_id, fingerprint, state, active_label, held)
      VALUES ($1, 'legacy', 'active', 'table 4', $2)`, [held.operationId, JSON.stringify(held)])
  } finally {
    await client.close()
  }
  const store = await openStore(dir, clock)
  onTestFinished(store.close)
  return store
}

test('the first payment claim reserves a legacy hold from the saved lines, once stock arrives', async () => {
  const operationId = randomUUID()
  const basket = { operationId, items: [{ ...bread, quantity: 2 }], service: 'Dine in' as const, menuRevision: 0 }
  const held = { ...basket, label: 'Table 4', createdAt: clock().toISOString() }
  const store = await upgrade(held)
  const { holds, stock, checkout } = store
  await expect(holds.claim({ operationId, claimId: randomUUID() })).rejects.toBeInstanceOf(StockError)
  expect(await holds.list()).toEqual([held])
  await preparePracticeStock(store)
  await expect(checkout(basket)).rejects.toBeInstanceOf(StockError)
  const claim = { operationId, claimId: randomUUID() }
  const modified = { ...claim, items: [bread] }
  await expect(holds.claim(modified)).rejects.toMatchObject({ statusCode: 400 })
  await Promise.all([holds.claim(claim), holds.claim(claim)])
  expect((await stock.read()).bread.outlet).toBe(10)
  await expect(checkout({ ...basket, ...claim, items: [bread] })).rejects.toBeInstanceOf(StockError)
  const paid = await checkout({ ...basket, ...claim })
  expect(paid.batches).toMatchObject(basket.items)
  expect(await checkout({ ...basket, ...claim })).toEqual(paid)
  expect(await holds.list()).toEqual([])
  expect((await stock.read()).bread.outlet).toBe(10)
}, 30_000)

async function newDelivery(store: Store) {
  const product = (await store.menu.read()).products.find(item => item.id === 'coffee')!
  await store.menu.save({ operationId: randomUUID(), revision: 0, product: { ...product, stockMode: 'purchased' } })
  return store.purchases.receive({
    ...coffee, menuRevision: 1, operationId: randomUUID(), lot: 'A', manufactured: day, expiry: day,
  }, 'barista')
}

async function secondBatch(store: Store) {
  await receiveBreadIngredients(store)
  const { batches } = store
  const { number } = await batches.save({
    productId: 'bread', operationId: randomUUID(), quantity: 1, days: 8, manufactured: day, menuRevision: 0, recipeRevision: 1,
  })
  await batches.complete(number, 1)
  await batches.dispatch(number, { operationId: randomUUID(), quantity: 1 })
  await batches.receive(number, { operationId: randomUUID(), quantity: 1 })
  return number
}

test('a newly tracked product joins a mixed hold without moving its scanned batch or taking a prior claim', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(store.close)
  await preparePracticeStock(store)
  const batch = await secondBatch(store)
  const basket = { operationId: randomUUID(), items: [bread, coffee], service: 'Takeaway' as const, menuRevision: 0 }
  const claim = { operationId: basket.operationId, claimId: randomUUID() }
  const { stock, holds } = store
  await stock.reserve({ orderId: basket.operationId, command: randomUUID(), items: basket.items, scan: batch })
  await holds.hold({ ...basket, label: 'Pickup' })
  const delivery = await newDelivery(store)
  const competing = { orderId: randomUUID(), command: randomUUID(), items: [coffee] }
  await stock.reserve(competing)
  await expect(holds.claim(claim)).rejects.toBeInstanceOf(StockError)
  expect((await stock.read()).bread.outlet).toBe(12)
  await stock.reserve({ ...competing, items: [], previous: competing.command, command: randomUUID() })
  await holds.claim(claim)
  const paid = await store.checkout({ ...basket, ...claim, menuRevision: 1 })
  expect(paid.batches).toEqual([{ ...bread, batch }, { ...coffee, batch: delivery.number }])
}, 30_000)

test('releasing payment keeps the stock reserved and an expired pick cannot switch to a fresh lot', async () => {
  let now = clock()
  const store = await openStore(undefined, () => now)
  onTestFinished(store.close)
  const { holds, stock } = store
  const operationId = randomUUID()
  await holds.hold({ operationId, label: 'Pickup', service: 'Dine in', menuRevision: 0, items: [coffee] })
  await newDelivery(store)
  await store.purchases.receive({
    ...coffee, menuRevision: 1, operationId: randomUUID(), lot: 'B', manufactured: day, expiry: '2026-12-20',
  }, 'barista')
  const claim = { operationId, claimId: randomUUID() }
  await holds.claim(claim)
  await holds.release(claim)
  expect((await stock.read()).coffee.outlet).toBe(1)
  now = new Date(day + 'T18:30:00Z')
  await expect(holds.claim({ operationId, claimId: randomUUID() })).rejects.toThrow('expired')
  await holds.discard(operationId)
  expect((await stock.read()).coffee.outlet).toBe(1)
}, 30_000)

test('an archived made-to-order line can still be removed before paying for the remaining items', async () => {
  const store = await openStore(undefined, clock)
  await stockCoffee(store, 1)
  const { menu, holds, checkout, close } = store
  onTestFinished(close)
  const operationId = randomUUID()
  const latte = { productId: 'latte', quantity: 1 }
  const basket = { operationId, service: 'Dine in' as const, menuRevision: 0, items: [coffee, latte] }
  await holds.hold({ ...basket, label: 'Table 4' })
  const product = (await menu.read()).products.find(item => item.id === latte.productId)!
  await menu.save({ revision: 0, operationId: randomUUID(), product: { ...product, active: false } })
  const claim = { operationId, claimId: randomUUID() }
  const correction = { service: basket.service, items: [coffee], menuRevision: 1 }
  const { reviewRef } = await reviewed(store, { operationId, ...correction })
  Object.assign(claim, { reviewRef })
  await holds.claim({ ...claim, reviewed: correction })
  await expect(checkout({ ...basket, ...claim, menuRevision: 1 })).rejects.toMatchObject({ statusCode: 412 })
  const paid = await checkout({ ...basket, ...claim, menuRevision: 1, items: [coffee] })
  expect(paid.lines).toMatchObject([coffee])
}, 30_000)
