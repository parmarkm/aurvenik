import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'

test('records actual production once and keeps the original plan', async () => {
  let clock = new Date('2026-12-13T09:00:00Z')
  const store = await openBakeryFixture(undefined, () => clock)
  onTestFinished(() => store.close())
  const plan = await store.batches.save({
    operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
    quantity: 14, manufactured: '2026-12-13', days: 7,
  })
  expect(plan.output).toBeUndefined()
  clock = new Date('2026-12-14T09:00:00Z')
  const complete = () => store.batches.complete(plan.number, 10)
  const [first, retry] = await Promise.all([complete(), complete()])
  expect(first).toEqual({
    ...plan, materialUse: { quantity: 14, at: clock.toISOString(), actor: 'local-demo' },
    labelJob: { id: 'P000001', createdAt: clock.toISOString(), attempts: [] }, output: {
      quantity: 10, manufactured: '2026-12-14', expiry: '2026-12-21',
      completedAt: clock.toISOString(), completedBy: 'local-demo',
    },
  })
  expect(retry).toEqual(first)
  const { balances } = await store.inventory.read()
  expect(balances.find(row => row.name === 'Wheat flour')).toMatchObject({ used: 7_000, available: 93_000 })
  await expect(store.batches.complete(plan.number, 11)).rejects.toMatchObject({ statusCode: 409 })
  expect((await store.batches.read()).plans).toEqual([first])
}, 30000)
