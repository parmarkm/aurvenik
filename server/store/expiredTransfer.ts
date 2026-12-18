import { BatchError, type BatchPlan } from '../../shared/batches'
import { dispatchBalances, type DispatchBalance } from '../../shared/transfer'
import type { DispatchLink, WasteInput } from '../../shared/waste'
import { checkArrival } from './stockMovement'
import { tradingWindow } from './tradingDay'

type Stock = Pick<BatchPlan, 'purchase' | 'output' | 'receipts' | 'dispatches' | 'waste'>
type Selection = Pick<WasteInput, 'dispatchId' | 'pieces'>

// Retain oldest-first accounting for pending pre-upgrade bulk reports.
// Never infer which labelled pieces arrived or returned.
function takeFromDispatches(rows: DispatchBalance[], quantity: number) {
  const links: DispatchLink[] = []
  for (const row of rows) {
    if (row.waiting) throw new BatchError('Choose the original dispatch and identify the expired pieces.', 409)
    const count = Math.min(row.remaining, quantity)
    links.push({ dispatchId: row.send.operationId, quantity: count })
    quantity -= count
    if (!quantity) return links
  }
  throw new BatchError('Only record expired units still in transit. Refresh the batch and check the count.', 409)
}

export function expiredDispatchLinks(plan: Stock, quantity: number, now: Date, target: Selection = {}) {
  if (!plan.output || plan.purchase) throw new BatchError('Choose a completed bakery batch.', 409)
  if (plan.output.expiry >= tradingWindow(now, '00:00').day) {
    throw new BatchError('This batch has not expired. Use normal outlet receiving.', 409)
  }
  const rows = dispatchBalances(plan).filter(row => row.remaining > 0)
  const { dispatchId, pieces } = target
  if (!dispatchId) return takeFromDispatches(rows, quantity)
  checkArrival(rows.find(row => row.send.operationId === dispatchId), { quantity, pieces })
  return [{ dispatchId, quantity, ...(pieces && { pieces }) }]
}
