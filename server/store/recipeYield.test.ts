import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import { scaledGrams } from '../../shared/recipeYield'
import { recipeProposal } from '../recipes'
import { openStore } from './index'

test('new batches keep the reviewed yield and reject partial runs before saving', async () => {
  const store = await openStore(undefined, () => new Date('2026-12-13T08:00:00Z'))
  onTestFinished(() => store.close())
  const base = { productId: 'bread', menuRevision: 0, recipeRevision: 1, quantity: 10, manufactured: '2026-12-13', days: 7 }
  const old = await store.batches.save({ ...base, operationId: randomUUID() })
  expect(old).toMatchObject({ yieldUnits: 1, recipeRuns: 10 })
  const proposal = await recipeProposal(store, 'Set recipe yield for Sourdough Loaf to 8 units', defaultSettings.ai)
  expect(proposal).toEqual({ productId: 'bread', menuRevision: 0, revision: 1, change: { action: 'yield', units: 8 } })
  const input = { ...proposal, operationId: randomUUID() }
  const [first, replay] = await Promise.all([store.recipes.save(input), store.recipes.save(input)])
  expect(first).toMatchObject({ revision: 2, yieldUnits: 8, ingredients: old.ingredients })
  expect(replay).toEqual(first)
  const next = { ...base, recipeRevision: 2, operationId: randomUUID() }
  await expect(store.batches.save(next)).rejects.toThrow('whole recipes')
  await expect(store.batches.save({ ...next, quantity: 7 })).rejects.toThrow('whole recipes')
  const batch = await store.batches.save({ ...next, quantity: 16 })
  expect(batch.recipeRuns).toBe(2)
  expect(batch.yieldUnits).toBe(8)
  expect(scaledGrams(batch.ingredients[1].grams, batch.quantity, batch.yieldUnits!)).toBe(700)
  const line = first.ingredients[0]
  const changed = await store.recipes.save({ ...input, operationId: randomUUID(), revision: 2,
    change: { action: 'set', ingredientId: line.id, expectedGrams: line.grams, grams: 600 } })
  expect(changed.yieldUnits).toBe(8)
  expect((await store.batches.read()).plans).toEqual([batch, old])
}, 30_000)

test('an older recipe without a yield needs explicit sizing before production', async () => {
  const store = await openStore(undefined, () => new Date('2026-12-13T08:00:00Z'))
  onTestFinished(() => store.close())
  const item = { productId: 'croissant', menuRevision: 0 }
  const recipe = await store.recipes.save({
    ...item, operationId: randomUUID(), revision: 0,
    change: { action: 'create', ingredients: [{ name: 'Butter', grams: 100 }] },
  })
  const plan = { ...item, operationId: randomUUID(), quantity: 12, manufactured: '2026-12-13', days: 2 }
  await expect(store.batches.save({ ...plan, recipeRevision: recipe.revision })).rejects.toThrow('Set the recipe yield')
  expect((await store.batches.read()).plans).toEqual([])
  const sized = await store.recipes.save({
    ...item, operationId: randomUUID(), revision: recipe.revision, change: { action: 'yield', units: 6 },
  })
  expect(await store.batches.save({ ...plan, recipeRevision: sized.revision })).toMatchObject({ recipeRuns: 2 })
  expect((await store.inventory.read()).movements).toEqual([])
}, 30_000)

test('switching to resale blocks recipe changes through the prompt and the store', async () => {
  const store = await openStore()
  onTestFinished(() => store.close())
  const menu = await store.menu.read()
  const product = menu.products.find(item => item.id === 'bread')!
  await store.menu.save({ operationId: randomUUID(), revision: menu.revision, product: { ...product, stockMode: 'purchased' } })
  const prompt = 'Set recipe yield for Sourdough Loaf to 8 units'
  await expect(recipeProposal(store, prompt, defaultSettings.ai)).rejects.toThrow('Resale items')
  await expect(store.recipes.save({
    operationId: randomUUID(), menuRevision: menu.revision + 1, productId: product.id, revision: 1,
    change: { action: 'yield', units: 8 },
  })).rejects.toThrow('Resale items')
  expect((await store.recipes.list()).find(row => row.productId === product.id)?.revision).toBe(1)
}, 30_000)
