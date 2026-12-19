import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { batchLocations } from '../../shared/batches'
import { dispatchBalances } from '../../shared/transfer'
import { openBakeryFixture } from '../../tests/bakery-store'

let store: Awaited<ReturnType<typeof openBakeryFixture>>
let now: Date
const day = '2026-12-16'
const move = (quantity: number, pieces?: number[]) => ({ quantity, pieces, operationId: randomUUID() })
const receive = (dispatchId: string, quantity: number, pieces?: number[]) => ({ ...move(quantity, pieces), dispatchId })
const state = async () => (await store.batches.read()).plans.find(plan => plan.number === 1)!
const conflict = { statusCode: 409 }

async function produce() {
  const row = await store.batches.save({
    operationId: randomUUID(), quantity: 12, productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: day, days: 1,
  })
  return store.batches.complete(row.number, 10)
}

beforeEach(async () => {
  now = new Date(day + 'T09:00:00+05:30')
  store = await openBakeryFixture(undefined, () => now)
  await produce()
}, 30_000)
afterEach(() => store.close())

async function checkHistory(second: { operationId: string }) {
  const { events } = await store.activity.read({ search: second.operationId })
  expect(events).toMatchObject([
    { action: 'Received at outlet', actor: 'barista', details: expect.stringContaining('pieces [10, 1]') },
    { action: 'Dispatched from bakery', actor: 'helper' },
  ])
}

test('distinct dispatches can arrive out of order, with exact pieces then consolidated stock at POS', async () => {
  const first = move(3)
  const second = move(4, [4, 1, 2, 10])
  await store.batches.dispatch(1, first, 'chef')
  await store.batches.dispatch(1, second, 'helper')
  await expect(store.batches.receive(1, move(1))).rejects.toMatchObject(conflict)
  await expect(store.batches.receive(1, receive(second.operationId, 1))).rejects.toMatchObject(conflict)
  await expect(store.batches.receive(1, receive(first.operationId, 1, [1]))).rejects.toMatchObject(conflict)
  await expect(store.batches.receive(1, receive(first.operationId, 4))).rejects.toMatchObject(conflict)
  const input = receive(second.operationId, 2, [10, 1])
  const accept = () => store.batches.receive(1, input, 'barista')
  const [saved, replay] = await Promise.all([accept(), accept()])
  expect(replay).toEqual(saved)
  expect(saved.receipts).toMatchObject([{ ...input, receivedBy: 'barista' }])
  await checkHistory(second)
  expect(dispatchBalances(saved)).toMatchObject([{ remaining: 3 }, { remaining: 2, waiting: [4, 2] }])
  await expect(store.batches.receive(1, input, 'other')).rejects.toMatchObject(conflict)
  await expect(store.batches.receive(1, { ...input, pieces: [4, 2] }, 'barista')).rejects.toMatchObject(conflict)
  await store.batches.receive(1, receive(first.operationId, 3))
  expect(batchLocations(await state())).toEqual({ bakery: 3, transit: 2, received: 5 })
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 3, outlet: 5, batches: [{ number: 1, outlet: 5 }] })
  expect((await store.closing.view(false)).preview.stock).toMatchObject([{ produced: 10, bakery: 3, transit: 2, outlet: 5 }])
})

test('never dispatch beyond actual output or reuse a movement ID across batches or directions', async () => {
  const { batches } = store
  await produce()
  const send = move(2, [1, 2])
  const results = await Promise.allSettled([batches.dispatch(1, send), batches.dispatch(1, move(2, [1, 2]))])
  expect(results.map(x => x.status).sort()).toEqual(['fulfilled', 'rejected'])
  const { operationId } = (await state()).dispatches![0]
  await expect(batches.dispatch(1, move(1, [11]))).rejects.toMatchObject(conflict)
  await expect(batches.dispatch(1, move(2, [3, 3]))).rejects.toMatchObject({ statusCode: 400 })
  await expect(batches.dispatch(1, move(2, [3]))).rejects.toMatchObject({ statusCode: 400 })
  await expect(batches.dispatch(1, { ...send, operationId, pieces: [3, 4] })).rejects.toMatchObject(conflict)
  await expect(batches.dispatch(2, { ...send, operationId })).rejects.toMatchObject(conflict)
  await expect(batches.receive(1, { ...send, operationId })).rejects.toMatchObject(conflict)
  await expect(batches.dispatch(1, receive(operationId, 1))).rejects.toMatchObject({ statusCode: 400 })
  const claim = () => batches.receive(1, receive(operationId, 1, [1]))
  const both = await Promise.allSettled([claim(), claim()])
  expect(both.map(x => x.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(batchLocations(await state())).toEqual({ bakery: 8, transit: 1, received: 1 })
})

test('expired movements protect already received pieces and retain physical location after rejection', async () => {
  const first = move(3, [1, 3, 7])
  const second = move(2)
  await store.batches.dispatch(1, first)
  await store.batches.dispatch(1, second)
  const accepted = receive(first.operationId, 1, [3])
  await store.batches.receive(1, accepted)
  now = new Date('2026-12-18T00:00:00+05:30')
  expect((await store.batches.receive(1, accepted)).receipts).toHaveLength(1)
  await expect(store.batches.receive(1, receive(first.operationId, 1, [1]))).rejects.toThrow('expired')
  const entry = { ...receive(first.operationId, 1, [7]), photo: 'sample', reason: 'Expired', expiredTransfer: true as const }
  const report = (pieces: number[]) => store.waste.report(1, 'bakery', { ...entry, pieces }, 'chef')
  await expect(report([3])).rejects.toMatchObject(conflict)
  const returned = await report([7])
  expect(returned.dispatchLinks).toEqual([{ dispatchId: first.operationId, quantity: 1, pieces: [7] }])
  expect(await report([7])).toEqual(returned)
  await expect(report([1])).rejects.toMatchObject(conflict)
  await store.waste.decide(1, entry.operationId, 'rejected', 'owner')
  expect(dispatchBalances(await state())).toMatchObject([{ remaining: 1, waiting: [1] }, { remaining: 2 }])
  expect(batchLocations(await state())).toEqual({ bakery: 6, transit: 3, received: 1 })
  expect((await store.stock.read()).bread).toMatchObject({ outlet: 0, bakery: 0 })
})

test('retries return the original result while new commands reject counts changed after review', async () => {
  const { batches } = store
  const send = { ...move(6), expectedRemaining: 10 }
  const sent = await batches.dispatch(1, send)
  await expect(batches.dispatch(1, { ...move(2), expectedRemaining: 10 })).rejects.toThrow('Stock changed')
  const receiveTwo = { ...receive(send.operationId, 2), expectedRemaining: 6 }
  const received = await batches.receive(1, receiveTwo)
  await expect(batches.receive(1, { ...receiveTwo, operationId: randomUUID() })).rejects.toThrow('Stock changed')
  await expect(batches.receive(1, { ...receiveTwo, expectedRemaining: 4 })).rejects.toMatchObject(conflict)
  await batches.receive(1, { ...receive(send.operationId, 1), expectedRemaining: 4 })
  expect(await batches.dispatch(1, send)).toEqual(sent)
  expect(await batches.receive(1, receiveTwo)).toEqual(received)
  expect(batchLocations(await state())).toEqual({ bakery: 4, transit: 3, received: 3 })
})
