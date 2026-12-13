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

export async function recipeProposal(store: Storage, prompt: string, config: ModelConfig, key?: string) {
  const menu = await store.menu.read()
  const proposal = await proposeRecipe(prompt, menu, await store.recipes.list(), config, key)
  const current = (await store.recipes.list()).find(r => r.productId === proposal.productId)
  if ((current?.revision ?? 0) !== proposal.revision || (await store.menu.read()).revision !== menu.revision) {
    throw new RecipeError('The menu or recipe changed. Refresh recipes and ask again.', 409)
  }
  return proposal
}
