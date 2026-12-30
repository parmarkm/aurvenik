import { reviewed, stockChai } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openBakeryFixture } from '../../../tests/bakery-store'
import { openStore } from '../index'

type Store = Awaited<ReturnType<typeof openStore>>
const today = '2026-12-18'
const tomorrow = '2026-12-19'
const counted = (quantity: number) => ({ operationId: randomUUID(), quantity })

async function fixture(bakery = false) {
  let now = new Date(today + 'T09:00:00+05:30')
  const store = await (bakery ? openBakeryFixture : openStore)(undefined, () => now)
  onTestFinished(() => store.close())
  const set = (time: string) => { now = new Date(time) }
  return { store, set }
}

async function sellChai(store: Store, quantity: number) {
  const items = [{ productId: 'chai', quantity }]
  const order = { operationId: randomUUID(), service: 'Dine in' as const, items }
  await stockChai(store)
  Object.assign(order, await reviewed(store, order))
  await store.checkout(order)
  await store.checkout(order)
}

test('paid lines aggregate across IST midnight independently of close and include two years of context', async () => {
  const { store, set } = await fixture()
  const before = await store.productionAdvice()
  expect(before.firstTradingDay).toBeUndefined()
  expect(before.products.find(p => p.productId === 'chai')?.recipe).toBeUndefined()
  set('2024-12-18T10:00:00Z')
  await sellChai(store, 8)
  set('2024-12-19T10:00:00Z')
  await sellChai(store, 4)
  set(today + 'T18:29:59Z')
  await sellChai(store, 2)
  await sellChai(store, 3)
  set(today + 'T18:30:00Z')
  await sellChai(store, 1)
  const result = await store.productionAdvice()
  expect(result).toMatchObject({ firstTradingDay: '2024-12-18', today: tomorrow, asOf: today + 'T18:30:00.000Z' })
  const chai = result.products.find(p => p.productId === 'chai')
  expect(chai?.recipe).toMatchObject({ yieldUnits: 1, ingredients: [{ name: 'Water', grams: 100 }] })
  expect(result.products.find(p => p.productId === 'latte')?.recipe).toBeUndefined()
  expect(chai?.sales).toEqual([
    { day: '2024-12-19', quantity: 4 }, { day: today, quantity: 5 }, { day: tomorrow, quantity: 1 },
  ])
  expect(JSON.stringify(chai)).not.toMatch(/receipt|customer|total|price|operator|operationId/)
})

function plan(store: Store, quantity: number, days = 7) {
  return store.batches.save({
    ...counted(quantity), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: today, days,
  })
}

async function sellAndReserve(store: Store) {
  const items = [{ productId: 'bread', quantity: 2 }]
  const order = { operationId: randomUUID(), items, service: 'Takeaway' as const }
  await store.stock.reserve({ orderId: order.operationId, command: randomUUID(), items })
  await store.checkout(order)
  await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items })
}

async function finished(store: Store) {
  const { number } = await plan(store, 14, 1)
  await store.batches.complete(number, 14)
  await store.batches.dispatch(number, counted(10))
  await store.batches.receive(number, counted(8))
  await sellAndReserve(store)
  const damage = () => ({ ...counted(1), reason: 'Dropped', photo: 'evidence' })
  const waste = await store.waste.report(number, 'bakery', damage(), 'chef')
  await store.waste.decide(number, waste.operationId, 'approved', 'admin')
  await store.waste.report(number, 'outlet', damage(), 'barista')
}

test('finished stock excludes sales, reservations, pending and approved waste, expiry and duplicate reads', async () => {
  const { store, set } = await fixture(true)
  await finished(store)
  const bread = async () => (await store.productionAdvice()).products.find(p => p.productId === 'bread')
  const stock = await store.stock.read()
  const current = await bread()
  expect(current).toMatchObject({
    bakery: 3, inTransit: 2, outlet: 3, reserved: 2, sales: [{ day: today, quantity: 2 }], waste: 1, planned: 0,
  })
  expect(await bread()).toEqual(current)
  expect(await store.stock.read()).toEqual(stock)
  set(tomorrow + 'T18:29:59Z')
  expect(await bread()).toEqual(current)
  set(tomorrow + 'T18:30:00Z')
  expect(await bread()).toMatchObject({ bakery: 0, inTransit: 0, outlet: 0, reserved: 0, waste: 1 })
  set('2026-12-25T00:00:00+05:30')
  expect((await bread())?.waste).toBe(0)
})

test('only unstarted plans consume projected materials, while work due today uses the units started', async () => {
  const { store, set } = await fixture(true)
  await plan(store, 2)
  await plan(store, 3)
  const eta = 'T14:00+05:30'
  for (const due of [today, tomorrow]) {
    const { number } = await plan(store, 7)
    await store.batches.schedule(number, { revision: 0, startQuantity: 4, expectedReadyAt: due + eta })
  }
  await store.recipes.save({ operationId: randomUUID(), revision: 1, productId: 'bread', menuRevision: 0,
    change: { action: 'yield', units: 5 } })
  const stock = await store.inventory.read()
  const current = await store.productionAdvice()
  const bread = current.products.find(p => p.productId === 'bread')
  expect(bread).toMatchObject({ planned: 5, inProgress: 4, recipe: { yieldUnits: 5 }, plannedNeeds: current.pendingNeeds })
  expect(current.pendingNeeds.filter(n => n.name === 'Wheat flour')).toEqual([{ kind: 'ingredient', name: 'Wheat flour', quantity: 2500 }])
  expect(current.balances.find(n => n.name === 'Wheat flour')?.available).toBe(96_000)
  expect(await store.inventory.read()).toEqual(stock)
  set(tomorrow + 'T05:00:00Z')
  const next = await store.productionAdvice()
  expect(next.products.find(p => p.productId === 'bread')).toMatchObject({ planned: 0, inProgress: 4 })
  expect(next.pendingNeeds).toEqual([])
})

test('only active prepared items are shown alongside calendar periods and eligible stock', async () => {
  const { store, set } = await fixture()
  await plan(store, 1)
  const chai = (await store.menu.read()).products.find(p => p.id === 'chai')!
  await store.menu.save({ revision: 0, operationId: randomUUID(), product: { ...chai, stockMode: 'purchased' } })
  const bread = (await store.menu.read()).products.find(p => p.id === 'bread')!
  await store.menu.save({ revision: 1, operationId: randomUUID(), product: { ...bread, active: false } })
  const periods = [{ id: randomUUID(), type: 'festival' as const, name: 'Winter Fair', start: today, end: tomorrow }]
  await store.planningCalendar.save({ periods, revision: 0, operationId: randomUUID() }, 'owner')
  const lines = [{ code: 'ING-0001', quantity: 500, amount: 4000, tax: 0, expiry: today }]
  await store.materialBills.receive({ operationId: randomUUID(), invoiceNumber: 'F1', supplier: 'Mill', lines, invoiceDate: today }, 'chef')
  await store.inventory.save({ ...counted(300), action: 'dispose', name: 'Wheat flour', kind: 'ingredient',
    reason: 'Spilt', revision: (await store.inventory.read()).revision }, 'chef')
  const result = await store.productionAdvice()
  expect(result.products.some(p => ['chai', 'bread'].includes(p.productId))).toBe(false)
  expect(result).toMatchObject({ periods, menuRevision: 2, balances: [{ available: 200, pending: 300 }] })
  expect(result.bills[0].lines).toMatchObject(lines)
  expect(result.pendingNeeds).toContainEqual({ kind: 'ingredient', name: 'Wheat flour', quantity: 500 })
  set(tomorrow + 'T00:01:00Z')
  expect((await store.productionAdvice()).balances).toMatchObject([{ available: 0, expired: 500 }])
})
