import { payReviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'

let store: Awaited<ReturnType<typeof openBakeryFixture>>
let now: Date

beforeEach(async () => {
  now = new Date('2026-12-13T09:00Z')
  store = await openBakeryFixture(undefined, () => now)
}, 30_000)
afterEach(async () => { await store.close() })

function movement(quantity: number) {
  return { operationId: randomUUID(), quantity }
}

async function plan() {
  const { number } = await store.batches.save({
    ...movement(12), productId: 'bread', menuRevision: 0, recipeRevision: 1, days: 1, manufactured: '2026-12-13',
  })
  return number
}

async function stock(received: number) {
  const number = await plan()
  await store.batches.complete(number, 10)
  await store.batches.dispatch(number, movement(received))
  await store.batches.receive(number, movement(received))
  return number
}

async function sell(quantity: number) {
  const operationId = randomUUID()
  const items = [{ productId: 'bread', quantity }, { productId: 'coffee', quantity: 2 }]
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await stockCoffee(store, 2)
  return payReviewed(store, { operationId, items, service: 'Dine in' })
}

test('the production queue has no physical units until the chef records actual output', async () => {
  const number = await plan()
  expect((await store.dashboard.read(true)).batches).toMatchObject([{ number, planned: 12, produced: 0, availableBakery: 0 }])
  await store.batches.schedule(number, { revision: 0, expectedReadyAt: '2026-12-13T16:00+05:30' })
  expect((await store.dashboard.read(true)).batches[0].readyAt).toBe('2026-12-13T10:30:00.000Z')
  now = new Date('2026-12-14T09:00Z')
  await store.batches.complete(number, 10)
  const [completed] = (await store.dashboard.read(true)).batches
  expect(completed).toMatchObject({ number, produced: 10, availableBakery: 10, expiry: '2026-12-15' })
  expect(completed).not.toHaveProperty('readyAt')
})

test('repeated reads show live stock after a saved close and omit all financials for production staff', async () => {
  const number = await stock(7)
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const { preview } = await store.closing.view(false)
  await store.closing.submit({
    id: randomUUID(), day: preview.day, version: preview.version, cash: 0, counts: { [number]: { bakery: 3, outlet: 7 } },
  }, 'cashier')
  const sale = await sell(5)
  const live = await store.dashboard.read(true)
  expect(live.sales).toEqual({ total: sale.total, count: 1, units: 7 })
  expect(live.batches).toEqual([{
    number, productId: 'bread', name: 'Sourdough Loaf', planned: 12, expiry: '2026-12-14', expired: false,
    produced: 10, sold: 5, bakery: 3, outlet: 2, availableBakery: 3, availableOutlet: 2,
    requested: 0, pendingWaste: 0, waste: 0, reserved: 0, transit: 0,
  }])
  expect(await store.dashboard.read(true)).toEqual(live)
  const staff = await store.dashboard.read(false)
  expect(staff).not.toHaveProperty('sales')
  expect(staff.batches).toEqual(live.batches)
  expect((await store.closing.view(false)).record?.preview).toEqual(preview)
})

test('partial dispatch, open reservations and pending waste reduce availability independently', async () => {
  const number = await stock(5)
  const request = await store.replenishments.request(number, movement(3))
  await store.batches.dispatch(number, movement(2))
  await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items: [{ productId: 'bread', quantity: 2 }] })
  const damage = { ...movement(1), reason: 'Damaged', photo: 'evidence' }
  await store.waste.report(number, 'outlet', damage, 'cashier')
  await store.waste.report(number, 'bakery', { ...damage, ...movement(2) }, 'chef')
  expect((await store.dashboard.read(false)).batches).toMatchObject([{
    bakery: 3, outlet: 5, availableBakery: 1, availableOutlet: 2, transit: 2, requested: 1, reserved: 2, pendingWaste: 3, waste: 0,
  }])
  await store.waste.decide(number, damage.operationId, 'approved', 'owner')
  await store.replenishments.cancel(number, request.operationId)
  expect((await store.dashboard.read(false)).batches).toMatchObject([{
    outlet: 4, availableOutlet: 2, requested: 0, pendingWaste: 2, waste: 1,
  }])
})

test('stock expires at midnight IST even when the trading day continues after midnight', async () => {
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  await stock(7)
  now = new Date('2026-12-14T18:29Z')
  await sell(5)
  now = new Date('2026-12-14T18:30Z')
  expect(await store.dashboard.read(true)).toMatchObject({
    asOf: now.toISOString(), today: '2026-12-15', day: '2026-12-14', cutoff: '02:00', sales: { count: 1 },
    batches: [{ expired: true, bakery: 3, outlet: 2, sold: 5, availableOutlet: 0, availableBakery: 0 }],
  })
  now = new Date('2026-12-14T20:30Z')
  expect(await store.dashboard.read(true)).toMatchObject({
    day: '2026-12-15', sales: { count: 0, total: 0, units: 0 }, batches: [{ sold: 5 }],
  })
})

test('a depleted batch stays through its last sale day for both roles and then drops out', async () => {
  const number = await stock(10)
  now = new Date('2026-12-14T09:00Z')
  await sell(10)
  for (const includeSales of [false, true]) {
    expect((await store.dashboard.read(includeSales)).batches).toMatchObject([{ number, sold: 10, outlet: 0 }])
  }
  now = new Date('2026-12-15T09:00Z')
  expect((await store.dashboard.read(true)).batches).toEqual([])
})
