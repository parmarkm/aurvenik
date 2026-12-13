import { requestedRecipeYield } from '../shared/recipeYield'
import { menuKey, type MenuData } from '../shared/products'
import type { Recipe, RecipeEdit } from '../shared/recipes'
import type { FastifyInstance } from 'fastify'
import { RecipeError, recipeEditSchema } from '../shared/recipes'
import type { ModelConfig } from '../shared/settings'
import { proposeRecipe } from './assistant/recipe'
import type { openStore } from './store'

type Storage = Pick<Awaited<ReturnType<typeof openStore>>, 'recipes' | 'menu'>

export function registerRecipes(app: FastifyInstance, recipes: Storage['recipes']) {
  app.get('/api/recipes', async () => recipes.list())
  app.put('/api/recipes', async request => {
    const input = recipeEditSchema.safeParse(request.body)
    if (!input.success) throw new RecipeError('Check the ingredient names and weights.', 400)
    return recipes.save(input.data)
  })
}

function yieldProposal(request: NonNullable<ReturnType<typeof requestedRecipeYield>>, menu: MenuData, recipes: Recipe[]): Omit<RecipeEdit, 'operationId'> {
  const product = menu.products.find(item => item.active && menuKey(item.name) === request.product)
  const recipe = recipes.find(item => item.productId === product?.id)
  if (!recipe) throw new RecipeError('Use the full menu item name for an active product with a saved recipe.', 400)
  const change = { action: 'yield', units: request.units } as const
  return { productId: recipe.productId, menuRevision: menu.revision, revision: recipe.revision, change }
}

export async function recipeProposal(store: Storage, prompt: string, config: ModelConfig, key?: string) {
  const menu = await store.menu.read()
  const recipes = await store.recipes.list()
  const requested = requestedRecipeYield(prompt)
  const proposal = requested ? yieldProposal(requested, menu, recipes) : await proposeRecipe(prompt, menu, recipes, config, key)
  const current = (await store.recipes.list()).find(r => r.productId === proposal.productId)
  if ((current?.revision ?? 0) !== proposal.revision || (await store.menu.read()).revision !== menu.revision) {
    throw new RecipeError('The menu or recipe changed. Refresh recipes and ask again.', 409)
  }
  return proposal
}
