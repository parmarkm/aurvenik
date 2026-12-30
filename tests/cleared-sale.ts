import { randomUUID } from 'node:crypto'
import type { Checkout } from '../shared/contracts'
import type { openStore } from '../server/store'

type Store = Awaited<ReturnType<typeof openStore>>
const owner = { username: 'fixture-owner', role: 'admin' as const, current: () => true }

// Explicit Owner decision in the isolated sale tests. No changes to production seeding.
export async function approveRecipe(store: Store, productId: string) {
  const recipe = (await store.recipes.list()).find(row => row.productId === productId)
  if (!recipe) throw new Error('Missing test recipe for ' + productId)
  const { revision: menuRevision } = await store.menu.read()
  const query = { version: 1 as const, menuRevision, productId, recipeRevision: recipe.revision }
  const { installationId, decisionRevision, state } = await store.recipes.readSaleRecipeApproval(query, owner)
  if (state === 'approved') return
  await store.recipes.setSaleRecipeApproval({
    ...query, installationId, decisionRevision, confirmed: true, operationId: randomUUID(),
    target: 'approved', packaging: recipe.packaging?.length ? 'tracked' : 'none',
  }, owner)
}

export async function stockCoffee(store: Store, servings = 50) {
  const ingredients = [{ name: 'Coffee beans', grams: 18 }, { name: 'Milk', grams: 120 }]
  if (!(await store.recipes.list()).some(row => row.productId === 'coffee')) {
    const { revision: menuRevision } = await store.menu.read()
    await store.recipes.save({
      productId: 'coffee', revision: 0, menuRevision, operationId: randomUUID(),
      change: { action: 'create', ingredients, yieldUnits: 1 },
    })
  }
  for (const { name, grams } of ingredients) {
    await store.materials.receive({ name, quantity: servings * grams, kind: 'ingredient', operationId: randomUUID() }, owner.username)
  }
  await approveRecipe(store, 'coffee')
}

export async function reviewed<T extends Checkout>(store: Store, order: T, actor = 'local-demo') {
  const { operationId, cartCommand, items, service, menuRevision = 0 } = order
  const result = await store.reviewSaleReadiness({ operationId, cartCommand, items, service, menuRevision }, actor)
  if (result.status !== 'ready') throw new Error('Fixture failed review: ' + JSON.stringify(result.issues))
  return { ...order, ...(result.reviewRef && { reviewRef: result.reviewRef }) }
}

export async function payReviewed(store: Store, order: Checkout, actor = 'local-demo') {
  return store.checkout(await reviewed(store, order, actor), actor)
}

export async function stockLatte(store: Store) {
  const { revision: menuRevision } = await store.menu.read()
  await store.recipes.save({
    productId: 'latte', revision: 0, menuRevision, operationId: randomUUID(),
    change: { action: 'create', ingredients: [{ name: 'Milk', grams: 160 }], yieldUnits: 1 },
  })
  await store.materials.receive({ name: 'Milk', quantity: 160, kind: 'ingredient', operationId: randomUUID() }, owner.username)
  await approveRecipe(store, 'latte')
}

export async function stockChai(store: Store) {
  if ((await store.recipes.list()).some(row => row.productId === 'chai')) return
  const { revision: menuRevision } = await store.menu.read()
  await store.recipes.save({
    productId: 'chai', revision: 0, menuRevision, operationId: randomUUID(),
    change: { action: 'create', ingredients: [{ name: 'Water', grams: 100 }], yieldUnits: 1 },
  })
  await store.materials.receive({ name: 'Water', quantity: 30000, kind: 'ingredient', operationId: randomUUID() }, owner.username)
  await approveRecipe(store, 'chai')
}
