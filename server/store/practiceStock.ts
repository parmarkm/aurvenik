import type { openStore } from './index'

const batchId = '51b33987-c992-48fb-a6df-bdbb30050001'
const dispatchId = '51b33987-c992-48fb-a6df-bdbb30050002'
const receiptId = '51b33987-c992-48fb-a6df-bdbb30050003'

// Explicit practice databases only. Never add sample quantities to a business database.
export async function preparePracticeStock(store: Awaited<ReturnType<typeof openStore>>) {
  const { batches } = store
  const { today, plans } = await batches.read()
  const existing = plans.find(row => row.operationId === batchId)
  if (existing?.receipts?.some(row => row.operationId === receiptId)) return
  const quantity = 12
  const plan = existing ?? await batches.save({
    operationId: batchId, menuRevision: 0, recipeRevision: 1, productId: 'bread',
    quantity, manufactured: today, days: 7,
  })
  if (!plan.output) await batches.complete(plan.number, quantity)
  await batches.dispatch(plan.number, { quantity, operationId: dispatchId })
  await batches.receive(plan.number, { quantity, operationId: receiptId })
}
