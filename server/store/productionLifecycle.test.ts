import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
let store: Store
let now: Date
const day = '2026-12-13'
const expectedReadyAt = day + 'T18:00+05:30'
const review = { manufactured: day, expiry: day, revision: 0 }
const output = { quantity: 7, review }
const conflict = { statusCode: 409 }

beforeEach(async () => {
  now = new Date(day + 'T10:15:00Z')
  store = await openBakeryFixture(undefined, () => now)
  await store.batches.save({
    operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: day, days: 7,
  })
}, 30_000)

afterEach(async () => { await store.close() })

test('a stage can change without moving the estimate or creating stock, stale forms cannot finish output', async () => {
  const start = { revision: 0, expectedReadyAt, stage: 'Preparation' as const }
  const first = await store.batches.schedule(1, start, 'chef')
  now = new Date(day + 'T14:00:00Z') // Estimate passed. The chef can still report the actual stage.
  const advance = () => store.batches.schedule(1, { revision: 1, expectedReadyAt, stage: 'Baking' }, 'chef')
  const [baking, replay] = await Promise.all([advance(), advance()])
  expect(replay).toEqual(baking)
  expect(baking.production).toMatchObject({
    expectedReadyAt: first.production?.expectedReadyAt, stage: 'Baking', revision: 2, startedAt: first.production?.startedAt,
  })
  expect((await store.dashboard.read(false)).batches[0]).toMatchObject({ stage: 'Baking', produced: 0, availableBakery: 0 })
  await expect(store.batches.schedule(1, { revision: 1, expectedReadyAt, stage: 'Cooling' })).rejects.toMatchObject(conflict)
  await expect(store.batches.complete(1, output, 'chef')).rejects.toMatchObject(conflict)
  const done = await store.batches.complete(1, { quantity: 7, review: { ...review, revision: 2 } }, 'chef')
  expect(done.output).toMatchObject({ quantity: 7, expiry: day, completedBy: 'chef', completedAt: now.toISOString() })
  await expect(store.batches.schedule(1, { revision: 2, expectedReadyAt, stage: 'Packing' })).rejects.toMatchObject(conflict)
  expect((await store.dashboard.read(false)).batches[0]).not.toHaveProperty('stage')
})

test('a same-day expiry overrides the plan for both locations and is preserved on a retry after midnight', async () => {
  const finish = (actor = 'chef') => store.batches.complete(1, output, actor)
  const [first, retry] = await Promise.all([finish(), finish()])
  expect(first).toEqual(retry)
  expect(first.expiry).toBe('2026-12-20')
  expect(first.output?.expiry).toBe(day)
  await expect(finish('owner')).rejects.toMatchObject(conflict)
  const changed = { quantity: 7, review: { ...review, expiry: '2026-12-14' } }
  await expect(store.batches.complete(1, changed, 'chef')).rejects.toMatchObject(conflict)
  const move = () => ({ operationId: randomUUID(), quantity: 3 })
  await store.batches.dispatch(1, move())
  await store.batches.receive(1, move())
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 4, outlet: 3 })
  now = new Date(day + 'T18:30:00Z')
  expect((await finish()).output).toEqual(first.output)
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 0, outlet: 0 })
  expect((await store.dashboard.read(false)).batches[0]).toMatchObject({ expired: true, expiry: day, bakery: 4, outlet: 3 })
  await expect(store.batches.dispatch(1, move())).rejects.toMatchObject(conflict)
})

test('stale dates or invalid expiry cannot create output, even with direct entry', async () => {
  for (const expiry of ['2026-12-12', '2027-12-14', '2027-02-29']) {
    const invalid = { ...output, review: { ...review, expiry } }
    await expect(store.batches.complete(1, invalid, 'chef')).rejects.toMatchObject({ statusCode: 400 })
  }
  now = new Date(day + 'T18:30:00Z')
  await expect(store.batches.complete(1, output, 'chef')).rejects.toMatchObject(conflict)
  expect((await store.batches.read()).plans[0].output).toBeUndefined()
  const dates = { manufactured: '2026-12-14', expiry: '2026-12-17', revision: 0 }
  const fresh = await store.batches.complete(1, { ...output, review: dates }, 'chef')
  expect(fresh.output).toMatchObject({ manufactured: dates.manufactured, expiry: dates.expiry, quantity: 7 })
})

async function checkLabelHistory(request: { operationId: string }, reprint: { operationId: string }) {
  const { events } = await store.activity.read({ search: 'Batch #1' })
  const requests = events.filter(row => row.action === 'Label print requested')
  expect(requests.map(row => row.actor)).toEqual(['helper', 'helper'])
  expect(requests.map(row => row.links.at(-1))).toEqual([reprint.operationId, request.operationId])
  expect(events.filter(row => row.action === 'Output confirmed')).toHaveLength(1)
}

test('the same label job handles concurrent requests, stale reprints and retries without producing more stock', async () => {
  const planId = (await store.batches.read()).plans[0].operationId
  const request = { planId, operationId: randomUUID(), revision: 0 }
  const print = () => store.batches.label(1, request, 'helper')
  await expect(print()).rejects.toMatchObject(conflict)
  const finished = await store.batches.complete(1, output, 'chef')
  expect(finished.labelJob).toMatchObject({ id: 'P000001', attempts: [] })
  const [first, retry] = await Promise.all([print(), print()])
  expect(first).toEqual(retry)
  expect(first.labelJob?.attempts).toEqual([{
    ...request, status: 'unconfirmed', requestedBy: 'helper', requestedAt: now.toISOString(),
  }])
  await expect(store.batches.label(1, request, 'other')).rejects.toMatchObject(conflict)
  await expect(store.batches.label(1, { ...request, planId: randomUUID() }, 'helper')).rejects.toMatchObject(conflict)
  const reprint = { ...request, operationId: randomUUID() }
  await expect(store.batches.label(1, reprint, 'helper')).rejects.toMatchObject(conflict)
  const second = await store.batches.label(1, { ...reprint, revision: 1 }, 'helper')
  expect(second.labelJob?.id).toBe(first.labelJob?.id)
  expect(second.labelJob?.attempts).toHaveLength(2)
  expect((await print()).labelJob).toEqual(second.labelJob)
  await checkLabelHistory(request, reprint)
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 7, outlet: 0 })
})
