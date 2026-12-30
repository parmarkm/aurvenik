import type { Services } from './ports'
import { packagingFor, packagingPrompt, packagingRequest } from '../shared/packaging'
import { requestedRecipeYield } from '../shared/recipeYield'
import { menuKey, type MenuData } from '../shared/products'
import type { Recipe, RecipeEdit } from '../shared/recipes'
import type { FastifyInstance } from 'fastify'
import { RecipeError, recipeChangeSchema, recipeEditSchema, validateRecipeChange } from '../shared/recipes'
import type { ModelConfig } from '../shared/settings'
import { proposeRecipe } from './assistant/recipe'
import { registerSaleApproval } from './recipes/sale'

type Storage = Pick<Services, 'recipes' | 'menu'>

export function registerRecipes(app: FastifyInstance, recipes: Storage['recipes']) {
  registerSaleApproval(app, recipes)
  app.get('/api/recipes', async () => recipes.list())
  app.put('/api/recipes', async request => {
    const input = recipeEditSchema.safeParse(request.body)
    if (!input.success) throw new RecipeError('Check recipe names and quantities.', 400)
    return recipes.save(input.data)
  })
}

type LocalRequest = NonNullable<ReturnType<typeof requestedRecipeYield | typeof packagingPrompt>>

function localProposal(request: LocalRequest, menu: MenuData, recipes: Recipe[]): Omit<RecipeEdit, 'operationId'> {
  const product = menu.products.find(item => item.active && menuKey(item.name) === request.product)
  if (product?.stockMode === 'purchased') throw new RecipeError('Resale items use purchased stock. Choose a prepared product.', 400)
  const recipe = recipes.find(item => item.productId === product?.id)
  if (!recipe) throw new RecipeError('Use the full menu item name for an active product with a saved recipe.', 400)
  const change: RecipeEdit['change'] = 'units' in request
    ? { action: 'yield', units: request.units }
    : { action: 'packaging', packaging: packagingFor(request, recipe.packaging) }
  if (!recipeChangeSchema.safeParse(change).success) throw new RecipeError('Use up to 40 distinct packaging materials.', 400)
  validateRecipeChange(recipe, change)
  return { productId: recipe.productId, menuRevision: menu.revision, revision: recipe.revision, change }
}

export async function recipeProposal(store: Storage, prompt: string, config: ModelConfig, key?: string) {
  const menu = await store.menu.read()
  const recipes = await store.recipes.list()
  const requested = requestedRecipeYield(prompt) ?? packagingPrompt(prompt)
  if (!requested && packagingRequest(prompt)) {
    throw new RecipeError('Try “Set packaging for Sourdough Loaf to 1 Bread bag per unit”.', 400)
  }
  const proposal = requested ? localProposal(requested, menu, recipes) : await proposeRecipe(prompt, menu, recipes, config, key)
  const current = (await store.recipes.list()).find(r => r.productId === proposal.productId)
  if ((current?.revision ?? 0) !== proposal.revision || (await store.menu.read()).revision !== menu.revision) {
    throw new RecipeError('The menu or recipe changed. Refresh recipes and ask again.', 409)
  }
  return proposal
}
