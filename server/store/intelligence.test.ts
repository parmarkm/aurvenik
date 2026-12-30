import { approveRecipe, payReviewed } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { openStore } from './index'

test('a background cycle catches changing supplies, clears resolved alerts and can recover the last complete report', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'intelligence-'))
  let now = new Date('2026-12-17T18:29:55Z')
  let store = await openStore(dir, () => now, true)
  try {
    await exercise(store, next => { now = next })
    const saved = await store.intelligence.latest()
    await store.close()
    store = await openStore(dir, () => now, true)
    expect(await store.intelligence.latest()).toEqual(saved)
    const again = await store.intelligence.check()
    expect(again).toEqual(saved)
    expect((await store.productionAdvice()).products.find(row => row.productId === 'coffee')?.history).toHaveLength(1)
  } finally {
    await store.close()
    await rm(dir, { recursive: true, force: true })
  }
}, 60_000)

type Store = Awaited<ReturnType<typeof openStore>>

async function stock(store: Store) {
  for (const [name, quantity] of [['Coffee beans', 72], ['Milk', 480]] as const) {
    await store.materials.receive({ operationId: randomUUID(), name, quantity, kind: 'ingredient' }, 'chef')
  }
}

async function exercise(store: Store, set: (now: Date) => void) {
  expect(await store.intelligence.latest()).toBeUndefined()
  await stock(store)
  await store.intelligence.check()
  const items = [{ productId: 'coffee', quantity: 4 }]
  await approveRecipe(store, 'coffee')
  await payReviewed(store, { operationId: randomUUID(), service: 'Takeaway', items })
  set(new Date('2026-12-17T18:30:55Z'))
  const before = await store.inventory.read()
  const result = await store.intelligence.check()
  expect(result).toMatchObject({ today: '2026-12-18' })
  expect(result.signals).toContainEqual(expect.objectContaining({ id: 'coffee', reason: 'Materials short' }))
  expect(JSON.stringify(result)).not.toMatch(/operationId|customer|username|recipeRevision|price|receiptId/)
  expect(await store.inventory.read()).toEqual(before)
  expect(await store.intelligence.check()).toEqual(result)
  await stock(store)
  set(new Date('2026-12-17T18:31:55Z'))
  const next = await store.intelligence.check()
  expect(next.signals.some(signal => signal.id === 'coffee')).toBe(false)
  expect((await store.productionAdvice()).products.find(row => row.productId === 'coffee')?.openingForecast).toBe(4)
  expect((await store.batches.read()).plans).toEqual([])
  expect((await store.today()).count).toBe(0)
}
