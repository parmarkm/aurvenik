import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { openStore } from './index'

test('records actual production once and keeps the original plan', async () => {
  let clock = new Date('2026-12-13T09:00:00Z')
  const store = await openStore(undefined, () => clock)
  try {
    const plan = await store.batches.save({
      operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
      quantity: 14, manufactured: '2026-12-13', days: 7,
    })
    expect(plan.output).toBeUndefined()
    clock = new Date('2026-12-14T09:00:00Z')
    const complete = () => store.batches.complete(plan.number, 10)
    const [first, retry] = await Promise.all([complete(), complete()])
    expect(first).toEqual({
      ...plan, labelJob: { id: 'P000001', createdAt: clock.toISOString(), attempts: [] }, output: {
        quantity: 10, manufactured: '2026-12-14', expiry: '2026-12-21',
        completedAt: clock.toISOString(), completedBy: 'local-demo',
      },
    })
    expect(retry).toEqual(first)
    await expect(store.batches.complete(plan.number, 11)).rejects.toMatchObject({ statusCode: 409 })
    expect((await store.batches.read()).plans).toEqual([first])
  } finally { await store.close() }
}, 30000)
