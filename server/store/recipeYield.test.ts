import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import { scaledGrams } from '../../shared/recipeYield'
import { recipeProposal } from '../recipes'
import { openStore } from './index'

test('yield is optional for old plans, versioned for edits and snapshotted with new batches', async () => {
  const store = await openStore(undefined, () => new Date('2026-12-13T08:00:00Z'))
  try {
    const base = { productId: 'bread', menuRevision: 0, recipeRevision: 1, quantity: 10, manufactured: '2026-12-13', days: 7 }
    const old = await store.batches.save({ ...base, operationId: randomUUID() })
    expect(old.yieldUnits).toBeUndefined()
    const proposal = await recipeProposal(store, 'Set recipe yield for Sourdough Loaf to 8 units', defaultSettings.ai)
    expect(proposal).toEqual({ productId: 'bread', menuRevision: 0, revision: 1, change: { action: 'yield', units: 8 } })
    const input = { ...proposal, operationId: randomUUID() }
    const [first, replay] = await Promise.all([store.recipes.save(input), store.recipes.save(input)])
    expect(first).toMatchObject({ revision: 2, yieldUnits: 8, ingredients: old.ingredients })
    expect(replay).toEqual(first)
    const batch = await store.batches.save({ ...base, recipeRevision: 2, operationId: randomUUID() })
    expect(batch.yieldUnits).toBe(8)
    expect(scaledGrams(batch.ingredients[1].grams, batch.quantity, batch.yieldUnits!)).toBe(438)
    const line = first.ingredients[0]
    const changed = await store.recipes.save({ ...input, operationId: randomUUID(), revision: 2,
      change: { action: 'set', ingredientId: line.id, expectedGrams: line.grams, grams: 600 } })
    expect(changed.yieldUnits).toBe(8)
    expect((await store.batches.read()).plans).toEqual([batch, old])
  } finally { await store.close() }
}, 30_000)
