import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-18'
const bread = { productId: 'bread', menuRevision: 0 }
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })
const plan = (store: Store, recipeRevision: number) => store.batches.save({
  ...bread, ...move(10), recipeRevision, manufactured: day, days: 1,
})

async function prepare() {
  let now = new Date(day + 'T09:00:00+05:30')
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  const catalog = await store.materialCatalog.read()
  const code = (name: string) => catalog.find(item => item.name === name)!.code
  const flour = code('Wheat flour')
  const bag = code('Bread bag')
  const lines = [flour, bag, code('Water'), code('Salt'), code('Sourdough starter')].map(value => ({
    code: value, amount: 12000, tax: 300, quantity: value === bag ? 20 : 1000,
  }))
  await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Test supplier', invoiceNumber: 'ABC/1', invoiceDate: day, lines,
  }, 'chef')
  return { store, flour, bag, expire: () => { now = new Date('2026-12-20T00:00:00+05:30') } }
}

async function produce(store: Store) {
  const packaging = [{ name: 'Bread bag', units: 2 }]
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 10 } })
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 2, change: { action: 'packaging', packaging } })
  await plan(store, 3)
  const request = { expectedReadyAt: day + 'T12:00+05:30', startQuantity: 8, stage: 'Proofing' as const, revision: 0 }
  await store.batches.schedule(1, request)
  await store.batches.schedule(1, request)
}

async function sellTwo(store: Store) {
  await store.batches.complete(1, 7)
  await store.batches.dispatch(1, move(6))
  await store.batches.receive(1, move(5))
  const items = [{ productId: 'bread', quantity: 2 }]
  const orderId = randomUUID()
  const command = randomUUID()
  await store.stock.reserve({ orderId, command, items: [{ productId: 'bread', quantity: 1 }], scan: 1 })
  await store.stock.reserve({ orderId, command: randomUUID(), previous: command, items, scan: 1 })
  const order = { operationId: orderId, items, service: 'Takeaway' as const }
  await store.checkout(order)
  await store.checkout(order)
  await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items: [{ productId: 'bread', quantity: 1 }] })
  return orderId
}

test('materials follow the production snapshot, dispatch and sale without reposting or exposing cash details', async () => {
  const { store, flour, bag, expire } = await prepare()
  await produce(store)
  const progress = await store.materialTrace.read(flour.toLowerCase())
  expect(progress.recipes).toMatchObject([{ name: 'Sourdough Loaf', revision: 3, quantity: 500, yieldUnits: 10 }])
  expect(progress.batches).toMatchObject([{ number: 1, started: 8, used: 400, plannedNeed: 500, stage: 'Proofing' }])
  const sale = await sellTwo(store)
  const before = await store.inventory.read()
  const trace = await store.materialTrace.read(bag)
  expect(trace.batches).toMatchObject([{
    planned: 10, used: 16, produced: 7, dispatched: 6, received: 5, bakery: 1, transit: 1,
    outlet: 3, reserved: 1, sold: 2, waste: 0, availableOutlet: 2, expired: false,
  }])
  expect(JSON.stringify(trace)).not.toContain(sale)
  expect(JSON.stringify(trace)).not.toMatch(/supplier|payment|total|actor|cash|price|orderId|ABC\/1/i)
  expect(await store.materialTrace.read(bag)).toEqual(trace)
  expect(await store.inventory.read()).toEqual(before)
  expire()
  expect((await store.materialTrace.read(flour)).batches).toMatchObject([
    { expired: true, availableOutlet: 0, availableBakery: 0, bakery: 1, outlet: 3, sold: 2, used: 400 },
  ])
}, 30_000)

test('missing yields stay unknown, and recipe edits cannot rewrite history or hide older depleted batches', async () => {
  const { store, flour, expire } = await prepare()
  await plan(store, 1)
  await store.batches.complete(1, 2)
  await store.batches.dispatch(1, move(2))
  await store.batches.receive(1, move(2))
  const orderId = randomUUID()
  const items = [{ productId: 'bread', quantity: 2 }]
  await store.stock.reserve({ orderId, command: randomUUID(), items })
  await store.checkout({ operationId: orderId, items, service: 'Takeaway' })
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 5 } })
  await plan(store, 2)
  expire()
  const trace = await store.materialTrace.read(flour)
  expect(trace.recipes[0]).toMatchObject({ revision: 2, quantity: 500, yieldUnits: 5 })
  expect(trace.batches).toMatchObject([{ number: 2, plannedNeed: 1000 }, { number: 1, sold: 2, recipeRevision: 1 }])
  expect(trace.batches[1].plannedNeed).toBeUndefined()
  expect(trace.batches.every(batch => batch.used === undefined)).toBe(true)
  await expect(store.materialTrace.read('UNKNOWN-ITEM')).rejects.toMatchObject({ statusCode: 400 })
}, 30_000)

test('disposal removes finished stock once, without exposing evidence or consuming materials twice', async () => {
  const { store, flour } = await prepare()
  await produce(store)
  await sellTwo(store)
  const damage = { ...move(1), reason: 'Damaged on shelf', photo: 'test evidence' }
  await store.waste.report(1, 'outlet', damage, 'counter')
  const pending = await store.materialTrace.read(flour)
  expect(pending.batches).toMatchObject([{
    used: 400, pendingWaste: 1, waste: 0, outlet: 3, reserved: 1, availableOutlet: 1,
  }])
  expect(JSON.stringify(pending)).not.toMatch(/evidence|Damaged|counter/i)
  await store.waste.decide(1, damage.operationId, 'approved', 'owner')
  expect((await store.materialTrace.read(flour)).batches).toMatchObject([{
    used: 400, pendingWaste: 0, waste: 1, outlet: 2, reserved: 1, availableOutlet: 1,
  }])
}, 30_000)
