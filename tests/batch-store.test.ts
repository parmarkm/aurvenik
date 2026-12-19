import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { batchInputSchema, expiryDate, type BatchInput } from '../shared/batches'
import { catalog } from '../shared/catalog'
import { openStore } from '../server/store'
import { createMenu, menuStore } from '../server/store/products'
import { createRecipes, recipeStore } from '../server/store/recipes'

const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }
const bread = { ...catalog.find(product => product.id === 'bread')!, active: true }
const beforeMidnight = () => new Date('2026-12-31T18:29:59.999Z')
const afterMidnight = () => new Date('2026-12-31T18:30:00Z')

function input(): BatchInput {
  return {
    operationId: randomUUID(), productId: bread.id, menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: '2026-12-31', days: 7,
  }
}

async function scratchStore() {
  const store = await openStore(undefined, beforeMidnight)
  onTestFinished(store.close)
  return store
}

test.each([
  ['2026-12-31', 7, '2027-01-07'], ['2028-02-28', 1, '2028-02-29'],
  ['2028-02-29', 365, '2029-02-28'], ['2026-03-07', 2, '2026-03-09'],
] as const)('adds calendar days to %s', (day, days, expected) => {
  expect(expiryDate(day, days)).toBe(expected)
  expect(expiryDate(day, days)).toBe(expected)
})

test.each([
  { quantity: 0 }, { quantity: 1000 }, { quantity: 1.5 }, { days: 0 }, { days: 366 }, { days: '7' },
  { manufactured: '2026-02-29' }, { manufactured: '2026-12-31T00:00Z' }, { expiry: '2027-01-15' },
  { ingredients: [] }, { recipeRuns: 5 }, { yieldUnits: 2 }, { name: 'Override' },
  { operationId: 'bad' }, { menuRevision: -1 }, { recipeRevision: 0 },
])('rejects malformed batch fields %j', patch => {
  expect(batchInputSchema.safeParse({ ...input(), ...patch }).success).toBe(false)
})

test('a reviewed snapshot saves once without scaling ingredient amounts or changing sales', async () => {
  const { batches, recipes, today } = await scratchStore()
  const request = input()
  const recipe = (await recipes.list()).find(row => row.productId === bread.id)!
  expect(recipe.ingredients).toContainEqual({ id: 'sample-bread-flour', name: 'Wheat flour', grams: 500 })
  const [first, retry] = await Promise.all([batches.save(request), batches.save(request)])
  expect(retry).toEqual(first)
  expect(first).toEqual({
    ...request, number: 1, name: bread.name, yieldUnits: 1, recipeRuns: 10, ingredients: recipe.ingredients, expiry: '2027-01-07',
  })
  await expect(batches.save({ ...request, days: 8 })).rejects.toMatchObject(conflict)
  const next = await batches.save(input())
  expect(next.number).toBeGreaterThan(first.number)
  expect(await batches.read()).toEqual({ today: '2026-12-31', plans: [next, first] })
  expect(await today()).toMatchObject({ count: 0, total: 0, day: '2026-12-31' })
})

test('failed checks leave the operation ID available to approve a corrected plan', async () => {
  const { menu, recipes, batches } = await scratchStore()
  const request = input()
  await expect(batches.save({ ...request, productId: 'unknown' })).rejects.toMatchObject(invalid)
  await expect(batches.save({ ...request, productId: 'coffee' })).rejects.toMatchObject(invalid)
  await expect(batches.save({ ...request, manufactured: '2027-01-01' })).rejects.toMatchObject(conflict)
  await recipes.save({
    operationId: randomUUID(), productId: bread.id, revision: 1, menuRevision: 0,
    change: { action: 'set', ingredientId: 'sample-bread-salt', expectedGrams: 10, grams: 12 },
  })
  await expect(batches.save(request)).rejects.toMatchObject(conflict)
  await menu.save({ operationId: randomUUID(), revision: 0, product: { ...bread, active: false } })
  const corrected = { ...request, recipeRevision: 2 }
  await expect(batches.save(corrected)).rejects.toMatchObject(conflict)
  await expect(batches.save({ ...corrected, menuRevision: 1 })).rejects.toMatchObject(conflict)
  expect((await batches.read()).plans).toEqual([])
  await menu.save({ operationId: randomUUID(), revision: 1, product: bread })
  const approved = await batches.save({ ...corrected, menuRevision: 2 })
  expect(approved.ingredients.find(line => line.name === 'Salt')?.grams).toBe(12)
})

test('a lost reply survives a restart, a renamed product, a new recipe and IST midnight', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-batches-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const request = input()
  const first = await openStore(dir, beforeMidnight)
  try {
    await first.batches.save(request)
    await first.recipes.save({
      operationId: randomUUID(), productId: bread.id, menuRevision: 0, revision: 1,
      change: { action: 'set', ingredientId: 'sample-bread-water', expectedGrams: 350, grams: 400 },
    })
    await first.menu.save({ operationId: randomUUID(), revision: 0, product: { ...bread, name: 'Country Loaf' } })
  } finally {
    await first.close()
  }
  const reopened = await openStore(dir, afterMidnight)
  onTestFinished(reopened.close)
  const saved = await reopened.batches.save(request)
  expect(saved.name).toBe(bread.name)
  expect(saved.ingredients.find(line => line.name === 'Water')?.grams).toBe(350)
  expect(await reopened.batches.read()).toEqual({ today: '2027-01-01', plans: [saved] })
  await expect(reopened.batches.save({ ...input(), menuRevision: 1, recipeRevision: 2 }))
    .rejects.toMatchObject(conflict)
}, 30000)

test('upgrading skips renamed or archived bread and never replaces a custom recipe', async () => {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await createMenu(db)
  const menu = menuStore(db)
  const recipes = recipeStore(db)
  await menu.save({ operationId: randomUUID(), revision: 0, product: { ...bread, active: false } })
  await createRecipes(db)
  expect((await recipes.list()).some(row => row.productId === bread.id)).toBe(false)
  await menu.save({ operationId: randomUUID(), revision: 1, product: { ...bread, name: 'Custom Loaf' } })
  await createRecipes(db)
  expect((await recipes.list()).some(row => row.productId === bread.id)).toBe(false)
  const custom = await recipes.save({
    operationId: randomUUID(), productId: bread.id, menuRevision: 2, revision: 0,
    change: { action: 'create', ingredients: [{ name: 'Rye flour', grams: 600 }] },
  })
  await menu.save({ operationId: randomUUID(), revision: 2, product: bread })
  await createRecipes(db)
  expect((await recipes.list()).find(row => row.productId === bread.id)).toEqual(custom)
})
