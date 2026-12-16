import { BatchError, dispatchedUnitsAccountedFor, type BatchPlan } from '../../shared/batches'
import type { DispatchLink } from '../../shared/waste'
import { tradingWindow } from './tradingDay'

type Stock = Pick<BatchPlan, 'purchase' | 'output' | 'receipts' | 'dispatches' | 'waste'>

// A batch scan identifies a lot, not an individual send. Ordinary receipts
// consume dispatches in order, followed by each recorded expired transfer.
function takeFromDispatches(plan: Stock, quantity: number) {
  const links: DispatchLink[] = []
  let skip = dispatchedUnitsAccountedFor(plan)
  for (const send of plan.dispatches ?? []) {
    const taken = Math.min(send.quantity, skip)
    skip -= taken
    const count = Math.min(send.quantity - taken, quantity)
    if (count) links.push({ dispatchId: send.operationId, quantity: count })
    quantity -= count
    if (!quantity) return links
  }
  throw new BatchError('Only record expired units still in transit. Refresh the batch and check the count.', 409)
}

export function expiredDispatchLinks(plan: Stock, quantity: number, now: Date) {
  if (!plan.output || plan.purchase) throw new BatchError('Choose a completed bakery batch.', 409)
  if (plan.output.expiry >= tradingWindow(now, '00:00').day) {
    throw new BatchError('This batch has not expired. Use normal outlet receiving.', 409)
  }
  return takeFromDispatches(plan, quantity)
}
