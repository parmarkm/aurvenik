import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { askAssistant } from '../assistant'
import { defaultSettings } from '../../shared/settings'
import { openBakeryFixture } from '../../tests/bakery-store'

test('starting and rescheduling production preserves stock and rejects stale estimates', async () => {
  let now = new Date('2026-12-13T08:00:00Z')
  const store = await openBakeryFixture(undefined, () => now)
  try {
    const { number } = await store.batches.save({
      operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
      quantity: 10, manufactured: '2026-12-13', days: 7,
    })
    const start = { expectedReadyAt: '2026-12-13T16:30+05:30', revision: 0 }
    const [started, retry] = await Promise.all([store.batches.schedule(number, start), store.batches.schedule(number, start)])
    expect(started.production).toEqual({
      expectedReadyAt: '2026-12-13T11:00:00.000Z', revision: 1, startedAt: now.toISOString(), updatedAt: now.toISOString(),
    })
    expect(started.output).toBeUndefined()
    expect(retry).toEqual(started)
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 0, outlet: 0 })
    now = new Date('2026-12-13T09:00:00Z')
    const change = { expectedReadyAt: '2026-12-13T17:00+05:30', revision: 1 }
    const updated = await store.batches.schedule(number, change)
    expect(updated.production).toMatchObject({ revision: 2, startedAt: started.production?.startedAt, updatedAt: now.toISOString() })
    await expect(store.batches.schedule(number, start)).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.batches.schedule(number, { expectedReadyAt: '2026-12-13T09:00Z', revision: 2 })).rejects.toMatchObject({ statusCode: 400 })
    const complete = await store.batches.complete(number, 8)
    expect(complete).toMatchObject({ production: updated.production, output: { quantity: 8 } })
    await expect(store.batches.schedule(number, { ...start, revision: 2 })).rejects.toMatchObject({ statusCode: 409 })
  } finally { await store.close() }
}, 30_000)

test('the ready-time prompt routes to Batches without a model call', async () => {
  const readSales = async () => { throw new Error('Unexpected sales lookup') }
  await expect(askAssistant('Start batch #12, ready 2026-12-13 16:30 IST', readSales, defaultSettings.ai))
    .resolves.toEqual({ task: 'batch' })
})
