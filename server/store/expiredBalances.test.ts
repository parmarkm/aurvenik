import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { ClosingStock } from '../../shared/closing'
import { StockError } from '../../shared/stock'
import { openBakeryFixture } from '../../tests/bakery-store'

let store: Awaited<ReturnType<typeof openBakeryFixture>>
let now: Date
let batch: number

const move = (quantity: number) => ({ operationId: randomUUID(), quantity })
const expired = (quantity: number) => ({
  ...move(quantity), expiredTransfer: true as const, reason: 'Expired in transit', photo: 'sample evidence',
})

beforeEach(async () => {
  now = new Date('2026-12-16T09:00:00+05:30')
  store = await openBakeryFixture(undefined, () => now)
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const plan = await store.batches.save({
    ...move(10), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-16', days: 1,
  })
  batch = plan.number
  await store.batches.complete(batch, 10)
  now = new Date('2026-12-17T23:59:59+05:30')
  await store.batches.dispatch(batch, move(7))
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 3, outlet: 0 })
  now = new Date('2026-12-18T00:00:00+05:30')
}, 30_000)

afterEach(async () => { await store.close() })

type Balance = Pick<ClosingStock, 'bakery' | 'outlet' | 'transit' | 'waste' | 'pendingWaste'>

async function expectPhysical(balance: Balance) {
  const row = { ...balance, produced: 10, sold: 0, reserved: 0 }
  const day = '2026-12-17'
  expect(await store.dashboard.read(true)).toMatchObject({
    day, today: '2026-12-18', sales: { count: 0, total: 0 },
    batches: [{ ...row, number: batch, expired: true, availableBakery: 0, availableOutlet: 0 }],
  })
  const { preview } = await store.closing.view(false)
  expect(preview).toMatchObject({ day, cash: 0, orders: 0, stock: [{ ...row, batch }] })
  const [plan] = (await store.batches.read()).plans
  expect(plan.receipts ?? []).toEqual([])
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 0, outlet: 0 })
}

async function expectSaleBlocked() {
  const items = [{ productId: 'bread', quantity: 1 }]
  const operationId = randomUUID()
  const order = { operationId, items, service: 'Takeaway' as const, menuRevision: 0 }
  for (const scan of [undefined, batch]) {
    const request = { orderId: operationId, command: randomUUID(), items, scan }
    await expect(store.stock.reserve(request)).rejects.toBeInstanceOf(StockError)
  }
  await expect(store.holds.hold({ ...order, label: 'Lunch' })).rejects.toBeInstanceOf(StockError)
  await expect(store.checkout(order)).rejects.toBeInstanceOf(StockError)
  expect((await store.today()).count).toBe(0)
}

async function draft(bakery: number, outlet: number) {
  const { preview: { day, cash, version } } = await store.closing.view(false)
  return { id: randomUUID(), day, cash, version, counts: { [batch]: { bakery, outlet } } }
}

test('expired arrivals and returns move physical counts once and stay off sale through review', async () => {
  await expectPhysical({ bakery: 3, outlet: 0, transit: 7, waste: 0, pendingWaste: 0 })
  const before = await draft(3, 0)
  const arrived = await store.waste.report(batch, 'outlet', expired(4), 'barista')
  await expectPhysical({ bakery: 3, outlet: 4, transit: 3, waste: 0, pendingWaste: 4 })
  await expect(store.closing.submit(before, 'barista')).rejects.toMatchObject({ statusCode: 409 })
  const returned = await store.waste.report(batch, 'bakery', expired(3), 'chef')
  await expectPhysical({ bakery: 6, outlet: 4, transit: 0, waste: 0, pendingWaste: 7 })
  await expectSaleBlocked()
  const reject = await store.waste.decide(batch, arrived.operationId, 'rejected', 'owner')
  expect(reject).toMatchObject({ status: 'rejected', location: 'outlet', quantity: 4 })
  await expectPhysical({ bakery: 6, outlet: 4, transit: 0, waste: 0, pendingWaste: 3 })
  await expectSaleBlocked()
  const approve = () => store.waste.decide(batch, returned.operationId, 'approved', 'owner')
  const [approved, retry] = await Promise.all([approve(), approve()])
  expect(approved).toMatchObject({ status: 'approved', location: 'bakery', quantity: 3 })
  expect(retry).toEqual(approved)
  await expectPhysical({ bakery: 3, outlet: 4, transit: 0, waste: 3, pendingWaste: 0 })
  await expectSaleBlocked()
})

test('corrected evidence after rejection uses the physical outlet count without moving the batch again', async () => {
  const arrival = await store.waste.report(batch, 'outlet', expired(4), 'barista')
  await store.waste.report(batch, 'bakery', expired(3), 'chef')
  await store.waste.decide(batch, arrival.operationId, 'rejected', 'owner')
  await expect(store.waste.report(batch, 'outlet', expired(4), 'barista')).rejects.toMatchObject({ statusCode: 409 })
  const evidence = { ...move(4), photo: 'replacement photo', reason: 'Expiry date visible' }
  const corrected = await store.waste.report(batch, 'outlet', evidence, 'barista')
  await expectPhysical({ bakery: 6, outlet: 4, transit: 0, waste: 0, pendingWaste: 7 })
  await store.waste.decide(batch, corrected.operationId, 'approved', 'owner')
  await expectPhysical({ bakery: 6, outlet: 0, transit: 0, waste: 4, pendingWaste: 3 })
  const close = await store.closing.submit(await draft(6, 0), 'barista')
  expect(await store.shortages.list()).toEqual([])
  expect(close.preview.stock).toMatchObject([{ batch, sold: 0, produced: 10, bakery: 6, outlet: 0, waste: 4 }])
})

test('a short count blocks overlapping disposal and loss until the expired unit is located', async () => {
  const arrived = await store.waste.report(batch, 'outlet', expired(4), 'barista')
  const saved = await store.closing.submit(await draft(3, 3), 'barista')
  const [shortage] = await store.shortages.list()
  expect(shortage).toMatchObject({ batch, location: 'outlet', expected: 4, counted: 3, conflict: 1, status: 'pending' })
  const approve = () => store.waste.decide(batch, arrived.operationId, 'approved', 'owner')
  await expect(approve()).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.shortages.decide({
    operationId: randomUUID(), number: shortage.number, decision: 'missing', reason: 'Recounted',
  }, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  await store.shortages.decide({
    operationId: randomUUID(), number: shortage.number, decision: 'found', reason: 'Found with expired packs',
  }, 'owner')
  await expectSaleBlocked()
  await approve()
  expect(await store.closing.saved(saved.input.day)).toEqual(saved)
  now = new Date('2026-12-18T02:00:00+05:30')
  const counts = { bakery: 3, outlet: 0, transit: 3, waste: 4, pendingWaste: 0, sold: 0 }
  expect(await store.dashboard.read(true)).toMatchObject({ day: '2026-12-18', batches: [{ ...counts, availableOutlet: 0 }] })
  expect((await store.closing.view(false)).preview.stock).toMatchObject([{ ...counts, batch }])
})
