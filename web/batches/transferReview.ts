import { batchLocations, type BatchPlan } from '../../shared/batches'
import type { TicketTarget } from './Ticket'

export function transferIssue(plan: BatchPlan, today: string, target: TicketTarget) {
  const expired = !!plan.output && plan.output.expiry < today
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
