import { expect } from 'vitest'
import type { openStore } from '../server/store'
import { owner } from './studioFixture'

// Neither an uploaded studio reference nor a promoted SOP is a sale decision.
export async function expectUncleared(store: Awaited<ReturnType<typeof openStore>>, studioId: string) {
  const actor = { ...owner, current: () => true }
  const menuRevision = (await store.menu.read()).revision
  const base = { version: 1 as const, menuRevision }
  const read = store.recipes.readSaleRecipeApproval
  const recipes = await store.recipes.list()
  for (const recipe of recipes) {
    expect(await read({ ...base, recipeRevision: recipe.revision, productId: recipe.productId }, actor))
      .toMatchObject({ state: 'pending', history: [] })
  }
  await expect(read({ ...base, productId: studioId, recipeRevision: 1 }, actor)).rejects.toMatchObject({ statusCode: 400 })
}
