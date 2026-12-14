import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { catalog } from '../../shared/catalog'
import { recipeEditSchema, type RecipeEdit } from '../../shared/recipes'
import { createMenu, menuStore } from './products'
import { createRecipes, recipeStore } from './recipes'

const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }
const flour = { name: 'Flour', grams: 500 }

function create(): RecipeEdit {
  return {
    operationId: randomUUID(), productId: 'croissant', menuRevision: 0, revision: 0,
    change: { action: 'create', ingredients: [flour, { name: 'Water', grams: 350 }] },
  }
}

function change(grams = 300, expectedGrams = 250, ingredientId = 'egg'): RecipeEdit {
  return {
    operationId: randomUUID(), productId: 'pineapple', menuRevision: 0, revision: 1,
    change: { action: 'set', ingredientId, expectedGrams, grams },
  }
}

async function open(dir?: string) {
  const client = new PGlite(dir)
  const db = drizzle(client)
  try {
    await createMenu(db)
    await createRecipes(db)
    return { menu: menuStore(db), recipes: recipeStore(db), close: () => client.close() }
  } catch (error) {
    await client.close()
    throw error
  }
}

async function scratchStore() {
  const store = await open()
  onTestFinished(store.close)
  return store
}

test('allows up to forty distinct lines and whole grams through one million', () => {
  const ingredients = Array.from({ length: 40 }, (_, i) => ({ name: 'Line ' + i, grams: i ? 1 : 1_000_000 }))
  const input = { ...create(), change: { action: 'create', ingredients } }
  expect(recipeEditSchema.safeParse(input).success).toBe(true)
})

test.each([
  [], [flour, { ...flour, name: ' FLOUR ' }], [{ ...flour, name: ' ' }], [{ ...flour, name: 'a\nb' }],
  [{ ...flour, grams: 0 }], [{ ...flour, grams: 1.2 }], [{ ...flour, grams: 1_000_001 }],
  [{ ...flour, id: 'caller' }], Array.from({ length: 41 }, (_, i) => ({ ...flour, name: 'Line ' + i })),
].map(ingredients => ({ ingredients })))('rejects invalid recipe lines %#', ({ ingredients }) => {
  const input = { ...create(), change: { action: 'create', ingredients } }
  expect(recipeEditSchema.safeParse(input).success).toBe(false)
})

test('concurrent creation assigns stable line IDs and blocks a second recipe for the same product', async () => {
  const { recipes } = await scratchStore()
  const input = create()
  const [saved, retry] = await Promise.all([recipes.save(input), recipes.save(input)])
  expect(retry).toEqual(saved)
  expect(saved).toMatchObject({ productId: 'croissant', revision: 1, ingredients: [flour, { name: 'Water' }] })
  const [first, second] = saved.ingredients
  expect(first.id).not.toEqual(second.id)
  await expect(recipes.save(create())).rejects.toMatchObject(conflict)
  await expect(recipes.save({ ...create(), revision: 1 })).rejects.toMatchObject(conflict)
  const revised = await recipes.save({ ...change(450, 500, first.id), productId: 'croissant' })
  expect(revised.ingredients).toEqual([{ ...first, grams: 450 }, second])
  expect((await recipes.list()).map(row => row.productId)).toEqual(['bread', 'croissant', 'pineapple'])
  expect(await recipes.save(input)).toEqual(saved)
})

test('competing changes cannot overwrite one another or reuse a prior approval', async () => {
  const { recipes } = await scratchStore()
  const [bread, before] = await recipes.list()
  expect(before.ingredients[0]).toEqual({ id: 'egg', name: 'Egg', grams: 250 })
  const requests = [change(), change(275)]
  const results = await Promise.allSettled(requests.map(recipes.save))
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(result => result.status === 'rejected')?.reason).toMatchObject(conflict)
  const approved = requests[results.findIndex(result => result.status === 'fulfilled')]
  const next = await recipes.save(approved)
  expect(next.revision).toBe(2)
  expect(next.ingredients.slice(1)).toEqual(before.ingredients.slice(1))
  await expect(recipes.save({ ...change(450), operationId: approved.operationId })).rejects.toMatchObject(conflict)
  expect(await recipes.list()).toEqual([bread, next])
})

test('check the menu, line, current grams and target before committing any change', async () => {
  const { menu, recipes } = await scratchStore()
  const [bread, original] = await recipes.list()
  await expect(recipes.save(change(300, 275))).rejects.toMatchObject(conflict)
  await expect(recipes.save(change(300, 250, 'absent'))).rejects.toMatchObject(invalid)
  await expect(recipes.save(change(250))).rejects.toMatchObject(invalid)
  await expect(recipes.save(change(-25))).rejects.toMatchObject(invalid)
  await expect(recipes.save({ ...create(), productId: 'unknown' })).rejects.toMatchObject(invalid)
  const product = { ...catalog.find(item => item.id === 'pineapple')!, active: true, name: 'Pineapple Slice' }
  await menu.save({ operationId: randomUUID(), revision: 0, product })
  await expect(recipes.save(change())).rejects.toMatchObject(conflict)
  expect(await recipes.list()).toEqual([bread, original])
  const input = { ...change(), menuRevision: 1 }
  const saved = await recipes.save(input)
  expect(saved.ingredients[0]).toMatchObject({ id: 'egg', grams: 300 })
  await menu.save({ operationId: randomUUID(), revision: 1, product: { ...product, active: false } })
  await expect(recipes.save({ ...change(350, 300), revision: 2, menuRevision: 2 })).rejects.toMatchObject(conflict)
  expect(await recipes.save(input)).toEqual(saved)
  expect(await recipes.list()).toEqual([bread, saved])
})

async function withRecipes<T>(dir: string, work: (recipes: ReturnType<typeof recipeStore>) => Promise<T>) {
  const store = await open(dir)
  try {
    return await work(store.recipes)
  } finally {
    await store.close()
  }
}

test('a lost acknowledgement recovers the exact revision after another edit and restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-recipes-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const input = change()
  const snapshots = await withRecipes(dir, async recipes => {
    const [saved, retry] = await Promise.all([recipes.save(input), recipes.save(input)])
    expect(retry).toEqual(saved)
    const current = await recipes.save({ ...change(350, 300), revision: 2 })
    const [bread] = await recipes.list()
    return { saved, current, bread }
  })
  await withRecipes(dir, async recipes => {
    expect(await recipes.save(input)).toEqual(snapshots.saved)
    expect(await recipes.list()).toEqual([snapshots.bread, snapshots.current])
  })
}, 30000)

test('a packaging edit stays with the recipe through ingredient and yield changes', async () => {
  const { recipes } = await scratchStore()
  const packaging = [{ name: 'Cake box', units: 1 }, { name: 'Label', units: 2 }]
  const add = { ...change(), change: { action: 'packaging', packaging } } as const
  const [first, retry] = await Promise.all([recipes.save(add), recipes.save(add)])
  expect(first).toMatchObject({ revision: 2, packaging })
  expect(retry).toEqual(first)
  await expect(recipes.save({ ...add, operationId: randomUUID() })).rejects.toMatchObject(conflict)
  await expect(recipes.save({ ...add, revision: 2, operationId: randomUUID() })).rejects.toMatchObject(invalid)
  const ingredients = await recipes.save({ ...change(), revision: 2 })
  expect(ingredients.packaging).toEqual(packaging)
  const revised = await recipes.save({ ...change(), revision: 3, change: { action: 'yield', units: 4 } })
  expect(revised.packaging).toEqual(packaging)
  const clear: RecipeEdit = { ...change(), revision: 4, change: { action: 'packaging', packaging: [] } }
  const result = await recipes.save(clear)
  expect(result).toEqual({ ...revised, revision: 5, packaging: [] })
  expect(await recipes.save(add)).toEqual(first)
  await expect(recipes.save({ ...clear, operationId: add.operationId })).rejects.toMatchObject(conflict)
})
