import type { BatchPlan } from '../../shared/batches'
import { outstanding } from '../../shared/replenishment'
import { stockPermission, type StockPrompt } from '../../shared/stockPrompt'
import type { TicketTarget } from './Ticket'

type Access = { reviewStock: boolean; dispatch: boolean; receive: boolean }
type Review = Extract<StockPrompt, { record?: number }>

// Within a batch, report and request numbers are positions in the append-only
// history. Always resolve against all entries, even when showing only open ones.
function reviewTarget(plan: BatchPlan, { action, record }: Review): TicketTarget | string {
  const cancel = action === 'cancel'
  const label = cancel ? 'request' : 'waste report'
  const rows = cancel ? plan.replenishments ?? [] : plan.waste ?? []
  const matches = rows.flatMap((item, index) => {
    if (record && record !== index + 1) return []
    const open = 'status' in item ? item.status === 'pending' : outstanding(item) > 0
    return open ? [{ id: item.operationId, ordinal: '#' + (index + 1) }] : []
  })
  if (!matches.length) return 'No matching pending ' + label + '. Refresh batches to check the latest status.'
  if (matches.length > 1) return 'Specify a ' + label + ' number for this batch. Pending entries include ' +
    matches.slice(0, 5).map(item => item.ordinal).join(', ') + '.'
  const id = matches[0].id
  if (cancel) return { number: plan.number, section: 'Requests', cancel: id }
  return { number: plan.number, section: 'Waste', review: { id, action } }
}

export function stockTarget(plans: BatchPlan[], intent: StockPrompt, access: Access): TicketTarget | string | { queue: true } {
  const permission = stockPermission(intent)
  if (permission === 'reviewStock' && !access.reviewStock) return 'Only the owner or executive chef can approve or reject waste.'
  if (permission === 'dispatch' && !access.dispatch) {
    return intent.action === 'expiredTransfer' ? 'Only bakery dispatch staff can record a return.' : 'Only bakery dispatch staff can report bakery waste.'
  }
  if (permission === 'receive' && !access.receive) return 'Only outlet receiving staff can do this.'
  const { number } = intent
  if (number === undefined) {
    const pending = plans.some(plan => plan.waste?.some(entry => entry.status === 'pending'))
    return pending ? { queue: true } : 'No waste reports awaiting review.'
  }
  const plan = plans.find(row => row.number === number)
  if (!plan) return 'No plan with this number. Check the saved plans and refresh.'
  if (!plan.output) return 'The chef must confirm actual output first.'
  if (intent.action === 'expiredTransfer') {
    return { number, section: 'Transfers', expiredTransfer: intent.quantity, location: intent.location }
  }
  if (intent.action === 'pending') return { number, section: 'Waste', pendingOnly: true }
  if (intent.action === 'report') {
    if (plan.purchase && intent.location === 'bakery') return 'Resale stock is at the outlet. Check the waste location.'
    return { number, section: 'Waste', waste: intent.quantity, location: intent.location, wasteReason: intent.reason }
  }
  return reviewTarget(plan, intent)
}
