import { openStore } from '../server/store'

// Only tests that bake sample loaves use this stock. Fixed IDs replay the
// same receipts across restarts without replenishing any quantities used.
const supplies = [
  ['Wheat flour', '20261218-1020-4856-87d5-000000000001'],
  ['Water', '20261218-1020-4856-87d5-000000000002'],
  ['Sourdough starter', '20261218-1020-4856-87d5-000000000003'],
  ['Salt', '20261218-1020-4856-87d5-000000000004'],
] as const

export async function receiveBreadIngredients(store: Awaited<ReturnType<typeof openStore>>) {
  for (const [name, operationId] of supplies) {
    await store.materials.receive({ kind: 'ingredient', name, quantity: 100_000, operationId }, 'baker')
  }
}

export async function openBakeryFixture(...args: Parameters<typeof openStore>) {
  const store = await openStore(...args)
  try {
    await receiveBreadIngredients(store)
    return store
  } catch (error) {
    await store.close()
    throw error
  }
}
