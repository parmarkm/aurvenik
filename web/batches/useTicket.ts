import { useState } from 'react'
import { useDuty } from '../StaffGate'
import type { BatchBook, BatchPlan } from '../../shared/batches'
import type { TicketTarget } from './Ticket'
import { transferIssue } from './transferReview'

function ticketIssue(plan: BatchPlan, today: string, next: TicketTarget) {
  if (next.label && (!plan.output || plan.purchase)) return 'A batch label requires confirmed bakery output.'
  if (next.stage && !next.readyAt && !plan.production) return 'Start production with a ready time before updating the stage.'
  if (next.shortageReason && plan.production) return 'Stock was checked at production start. Refresh and review this batch.'
  const issue = transferIssue(plan, today, next)
  if (issue) return issue
  if (plan.purchase && (next.readyAt || next.quantity || next.dispatching || next.receiving || next.replenish || next.location === 'bakery')) {
    return 'This supplier lot went directly to the outlet. Open the batch to check its receipt or report outlet waste.'
  }
  if (!plan.output && (next.dispatching || next.receiving || next.replenish || next.waste)) {
    return 'The chef must confirm actual output before stock can move or be reported as waste.'
  }
  if (plan.output && (next.quantity || next.readyAt || next.stage)) return 'The chef already confirmed output for this batch.'
  if (next.startQuantity && plan.production) return 'This batch has already started. Only its stage and ready time can change.'
  if (next.startQuantity && next.startQuantity > plan.quantity) return 'Start no more than the planned quantity.'
}

export function useTicket({ book, refresh: reload }: { book?: BatchBook; refresh: () => void }) {
  const dispatch = useDuty('dispatch')
  const receive = useDuty('productReceipt')
  const [target, view] = useState<TicketTarget>()
  const ticket = book?.plans.find(plan => plan.number === target?.number)
  function lookup(next: TicketTarget) {
    const expiredDestination = next.expiredTransfer ? next.location : undefined
    if (!dispatch && (next.dispatching || expiredDestination === 'bakery')) return 'Dispatch is not assigned to this account at the bakery.'
    if (!receive && (next.receiving || expiredDestination === 'outlet')) return 'Product receipt is not assigned to this account at the outlet.'
    const plan = book?.plans.find(item => item.number === next.number)
    if (!book || !plan) return 'No plan with this number. Check the saved plans and refresh.'
    const issue = ticketIssue(plan, book.today, next)
    if (issue) return issue
    view(next)
  }
  function refresh() {
    if (target) view({ number: target.number, section: target.section })
    reload()
  }
  return { ticket, target, view, lookup, refresh }
}
