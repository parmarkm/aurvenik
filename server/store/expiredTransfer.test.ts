import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { batchLocations, receivedUnits } from '../../shared/batches'
import { expiredDispatchLinks } from './expiredTransfer'
import { openBakeryFixture } from '../../tests/bakery-store'

const afterExpiry = new Date('2026-12-16T00:00:00+05:30')
const lastSecond = new Date(+afterExpiry - 1000)
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })
const report = (quantity: number) => ({
  ...move(quantity), photo: 'evidence', reason: 'Expired in transit', expiredTransfer: true as const,
})

async function setup() {
  let now = new Date('2026-12-14T08:00:00+05:30')
  const store = await openBakeryFixture(undefined, () => now)
  onTestFinished(store.close)
  const { batches, waste } = store
  const { number } = await batches.save({
    ...move(10), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-14', days: 1,
  })
  await batches.complete(number, 10)
  const first = move(3)
  const second = move(6)
  await batches.dispatch(number, first)
  await batches.dispatch(number, second)
  now = lastSecond
  const received = { ...move(2), dispatchId: first.operationId }
  await batches.receive(number, received)
  const read = async () => (await batches.read()).plans[0]
  return { batches, waste, first, second, received, number, read, expire() { now = afterExpiry } }
}

test('only expired transit can move, allocating after prior acceptances in dispatch order', async () => {
  const { batches, waste, first, second, number, read, received, expire } = await setup()
  const entry = report(4)
  const arrive = () => waste.report(number, 'outlet', entry, 'cashier')
  await expect(arrive()).rejects.toThrow('not expired')
  expect(await waste.photo(entry.operationId)).toBeUndefined()
  expire()
  await expect(batches.receive(number, move(1))).rejects.toThrow('expired')
  await expect(batches.dispatch(number, move(1))).rejects.toThrow('expired')
  const [arrival, replay] = await Promise.all([arrive(), arrive()])
  expect(replay).toEqual(arrival)
  expect(arrival.dispatchLinks).toEqual([
    { dispatchId: first.operationId, quantity: 1 }, { dispatchId: second.operationId, quantity: 3 },
  ])
  const returned = await waste.report(number, 'bakery', report(3), 'baker')
  expect(returned.dispatchLinks).toEqual([{ dispatchId: second.operationId, quantity: 3 }])
  expect(receivedUnits(await batches.receive(number, received))).toBe(2)
  expect(batchLocations(await read())).toEqual({ bakery: 4, transit: 0, received: 6 })
  expect((await read()).waste).toHaveLength(2)
}, 30_000)

test('two destinations cannot claim the same remaining units, and a decision does not reset transit', async () => {
  const { waste, number, read, expire } = await setup()
  expire()
  const input = report(7)
  const other = report(7)
  const results = await Promise.allSettled([
    waste.report(number, 'outlet', input, 'cashier'), waste.report(number, 'bakery', other, 'baker'),
  ])
  expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
  const plan = await read()
  expect(plan.waste).toHaveLength(1)
  const [{ operationId, location, reportedBy }] = plan.waste!
  const [saved, refused] = input.operationId === operationId ? [input, other] : [other, input]
  expect(await waste.photo(refused.operationId)).toBeUndefined()
  const rejected = await waste.decide(number, operationId, 'rejected', 'owner')
  expect(await waste.report(number, location, saved, reportedBy)).toEqual(rejected)
  await expect(waste.report(number, location, report(1), reportedBy)).rejects.toThrow('still in transit')
  expect(batchLocations(await read())).toEqual(batchLocations(plan))
}, 30_000)

test('waste and expired transfer submissions cannot repurpose an earlier report or its photo', async () => {
  const { waste, number, expire, read } = await setup()
  expire()
  const input = report(1)
  const { expiredTransfer, ...regular } = input
  await waste.report(number, 'outlet', regular, 'cashier')
  await expect(waste.report(number, 'outlet', input, 'cashier')).rejects.toThrow('already used')
  const arrived = report(2)
  await waste.report(number, 'outlet', arrived, 'cashier')
  for (const change of [{ expiredTransfer: undefined }, { photo: 'other' }, { reason: 'Other' }, { quantity: 1 }]) {
    await expect(waste.report(number, 'outlet', { ...arrived, ...change }, 'cashier')).rejects.toThrow('already used')
  }
  await expect(waste.report(number, 'outlet', arrived, 'other')).rejects.toThrow('already used')
  await expect(waste.report(number, 'bakery', arrived, 'cashier')).rejects.toThrow('already used')
  expect((await read()).waste?.[1].expiredTransfer).toBe(expiredTransfer)
  expect(batchLocations(await read()).transit).toBe(5)
}, 30_000)

test('legacy direct receipts never consume a dispatch, and purchased lots have no transit', () => {
  const output = { quantity: 10, manufactured: '2026-12-14', expiry: '2026-12-15' }
  const dispatch = { ...move(7), dispatchedAt: lastSecond.toISOString() }
  const direct = { ...move(3), receivedAt: lastSecond.toISOString() }
  const plan = { output, receipts: [direct], dispatches: [dispatch] }
  const links = () => expiredDispatchLinks(plan, 7, afterExpiry)
  expect(links()).toEqual([{ dispatchId: dispatch.operationId, quantity: 7 }])
  expect(links()).toEqual(links())
  const purchase = { ...direct, barcode: '123456', receivedBy: 'cashier', lot: 'A' }
  expect(() => expiredDispatchLinks({ ...plan, purchase }, 1, afterExpiry)).toThrow('bakery batch')
})
