import type { BatchPlan } from '../../shared/batches'
import { materialNeeds } from '../../shared/inventory'
import type { Services } from '../ports'

const batchId = '51b33987-c992-48fb-a6df-bdbb30050001'
const dispatchId = '51b33987-c992-48fb-a6df-bdbb30050002'
const receiptId = '51b33987-c992-48fb-a6df-bdbb30050003'

type Store = Pick<Services, 'materials' | 'recipes' | 'batches'>

async function prepareLoaves(store: Store, plan: BatchPlan) {
  if (plan.recipeRuns && !plan.materialUse) {
    const ingredients = materialNeeds(plan, plan.quantity)
    for (const [index, need] of ingredients.entries()) {
      const operationId = '51b33987-c992-48fb-a6df-bdbb30051' + String(index).padStart(3, '0')
      await store.materials.receive({ ...need, operationId }, 'practice')
    }
  }
  await store.batches.complete(plan.number, plan.quantity)
}

// Explicit practice databases only. Never add sample quantities to a business database.
export async function preparePracticeStock(store: Pick<Services, 'materials' | 'recipes' | 'batches'>) {
  const { batches, recipes, materials } = store
  const book = await recipes.list()
  const cafe = book.find(recipe => recipe.productId === 'coffee')
  if (cafe?.ingredients[0]?.id === 'sample-coffee-beans') {
    await materials.receive({ operationId: '51b33987-c992-48fb-a6df-bdbb30050004', kind: 'ingredient', name: 'Coffee beans', quantity: 180 }, 'practice')
    await materials.receive({ operationId: '51b33987-c992-48fb-a6df-bdbb30050005', kind: 'ingredient', name: 'Milk', quantity: 1200 }, 'practice')
  }
  const { today, plans } = await batches.read()
  const existing = plans.find(row => row.operationId === batchId)
  if (existing?.receipts?.some(row => row.operationId === receiptId)) return
  const bread = book.find(recipe => recipe.productId === 'bread')
  if (!existing && (bread?.ingredients[0]?.id !== 'sample-bread-flour' || bread.revision !== 1 || !bread.yieldUnits)) return
  const quantity = 12
  const plan = existing ?? await batches.save({
    operationId: batchId, menuRevision: 0, recipeRevision: 1, productId: 'bread',
    quantity, manufactured: today, days: 7,
  })
  if (!plan.output) await prepareLoaves(store, plan)
  await batches.dispatch(plan.number, { quantity, operationId: dispatchId })
  await batches.receive(plan.number, { quantity, operationId: receiptId })
}
