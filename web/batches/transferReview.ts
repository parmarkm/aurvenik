import { batchLocations, type BatchPlan } from '../../shared/batches'
import { dispatchBalances, unusedPieces } from '../../shared/transfer'
import type { TicketTarget } from './Ticket'

function checkSelection(plan: BatchPlan, target: TicketTarget, expired: boolean) {
  if ((target.history || target.labels) && (!plan.output || plan.purchase)) return 'Choose a completed bakery batch.'
  if (target.dispatching && target.pieces) {
    const available = new Set(unusedPieces(plan))
    if (target.pieces.some(n => !available.has(n))) return 'Check piece numbers against actual output and earlier dispatches.'
  }
  if (!target.ordinal && !target.labels) return
  const row = dispatchBalances(plan).find(entry => entry.ordinal === (target.ordinal ?? target.labels))
  if (!row?.remaining) return 'No pending units on this dispatch. Refresh transfers.'
  if (target.labels) {
    if (expired || !row.waiting?.length) return 'Only unexpired transfers with individual pieces have labels.'
    return
  }
  if (!!row.waiting !== !!target.pieces || target.pieces?.some(n => !row.waiting?.includes(n))) {
    return 'Match the pending pieces or bulk quantity to this dispatch.'
  }
  if ((target.receiving ?? target.expiredTransfer ?? 0) > row.remaining) return 'Only ' + row.remaining + ' remain on this dispatch.'
}

export function transferIssue(plan: BatchPlan, today: string, target: TicketTarget) {
  const expired = !!plan.output && plan.output.expiry < today
  const issue = checkSelection(plan, target, expired)
  if (issue) return issue
  const quantity = target.expiredTransfer
  if (quantity !== undefined) {
    if (plan.purchase) return 'Supplier stock goes directly to the outlet.'
    if (!expired) return 'Only expired batches can be recorded here. If the date changed, refresh Batches and try again.'
    const { transit } = batchLocations(plan)
    if (!transit) return 'No expired units remain in transit. Check Transfers for any unconfirmed report.'
    if (!target.location || !Number.isInteger(quantity) || quantity < 1 || quantity > transit) {
      return 'Check the destination and quantity. Only ' + transit + ' remain in transit.'
    }
  }
  if (expired && (target.dispatching || target.receiving || target.replenish)) {
    return 'This batch has expired. Open Transfers to record the arrival or return of expired units.'
  }
}
