import { transferPermission, transferPrompt } from '../../shared/transferPrompt'
import type { BatchPlan } from '../../shared/batches'
import { purchasePrompt } from '../../shared/purchasePrompt'
import type { PurchaseState } from './usePurchase'
import { expiredTransferExamples, mentionsExpiredTransfer, stockPrompt } from '../../shared/stockPrompt'
import { stockTarget } from './stockTarget'
import { batchAction, type BatchAction } from '../../shared/batchAction'
import { usePermission } from '../StaffGate'
import { mentionsProductionReview, productionPrompt } from '../../shared/productionPrompt'
import { productionSchedulePrompt } from '../../shared/productionSchedule'
import { useLayoutEffect, useRef, useState } from 'react'
import { requestedPlan } from '../../shared/planCode'
import { ApiError, reviewBatch } from '../api'
import { Prompt } from '../Prompt'
import { snapshot, type Basis, type Suggestion } from './model'
import type { TicketTarget } from './Ticket'

type Props = {
  lookup: (target: TicketTarget) => string | undefined
  plans: BatchPlan[]
  showQueue: () => void
  data: Basis
  purchase: PurchaseState
  open?: (suggestion: Suggestion) => void
}

function accept({ data, open }: Props, suggestion: Suggestion, warn: (message: string) => void) {
  try {
    snapshot(data, suggestion)
    open?.(suggestion)
  } catch { warn('The date, menu or recipe changed. Refresh batches and ask again.') }
}

type Access = { admin: boolean; dispatch: boolean; receive: boolean }

function actionTarget({ action, quantity, number }: BatchAction): TicketTarget {
  switch (action) {
    case 'output': return { number, quantity }
    case 'dispatch': return { number, dispatching: quantity }
    case 'receive': return { number, receiving: quantity }
    case 'request': return { number, section: 'Requests', replenish: quantity }
    case 'waste': return { number, section: 'Waste', waste: quantity }
  }
}

function lookupPurchase(text: string, state: PurchaseState, access: Access, warn: (message: string) => void) {
  const request = purchasePrompt(text)
  if (!request) return false
  if (!access.receive) warn('Only outlet receiving staff can receive purchases.')
  else if (state.pending || state.busy) warn('Finish the unconfirmed purchase before receiving another lot.')
  else {
    const error = state.open(request)
    if (error) warn(error)
  }
  return true
}

function lookupTransfer(text: string, props: Props, access: Access, warn: (message: string) => void) {
  const intent = transferPrompt(text)
  if (!intent) return false
  const permission = transferPermission(intent)
  if (permission === 'dispatch' && !access.dispatch) warn('Only bakery dispatch staff can confirm this movement.')
  else if (permission === 'receive' && !access.receive) warn('Only outlet receiving staff can confirm this movement.')
  else {
    const error = props.lookup({ ...intent, history: intent.action === 'history', section: 'Transfers' })
    if (error) warn(error)
  }
  return true
}

function lookupStock(text: string, props: Props, access: Access, warn: (message: string) => void) {
  const intent = stockPrompt(text)
  if (!intent) {
    if (!mentionsExpiredTransfer(text)) return false
    const example = access.receive ? expiredTransferExamples.outlet : expiredTransferExamples.bakery
    warn('Use one quantity, batch and destination. Try “' + example + '”.')
    return true
  }
  const target = stockTarget(props.plans, intent, access)
  if (typeof target === 'string') warn(target)
  else if ('queue' in target) props.showQueue()
  else {
    const error = props.lookup(target)
    if (error) warn(error)
  }
  return true
}

function lookupProduction(text: string, props: Props, warn: (message: string) => void) {
  const request = productionPrompt(text)
  if (!request) return false
  if (request.action !== 'label' && !props.open) warn('Only production staff can record a stage or actual output.')
  else {
    const target = request.action === 'label' ? { number: request.number, label: true } : request
    const error = props.lookup(target)
    if (error) warn(error)
  }
  return true
}

function lookupPlan(text: string, props: Props, access: Access, warn: (message: string) => void) {
  const schedule = productionSchedulePrompt(text)
  const requested = batchAction(text)
  const number = schedule?.number ?? requested?.number ?? requestedPlan(text)
  if (!number) return false
  if ((schedule || requested?.action === 'output') && !props.open) {
    warn('Only production staff can record the ready time or output.')
  } else if (requested?.action === 'dispatch' && !access.dispatch) {
    warn('Only bakery dispatch staff can send stock to the outlet.')
  } else if ((requested?.action === 'receive' || requested?.action === 'request') && !access.receive) {
    warn('Only outlet receiving staff can receive or request stock.')
  } else {
    const error = props.lookup(requested ? actionTarget(requested) : { number, readyAt: schedule?.expectedReadyAt, startQuantity: schedule?.startQuantity })
    if (error) warn(error)
  }
  return true
}

function useInstructions() {
  const current = useRef(0)
  useLayoutEffect(() => () => { current.current++ }, [])
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  function change(value: string) {
    current.current++
    set(value)
    wait(false)
    warn('')
  }
  return { text, busy, error, change, current, wait, warn }
}

function useSuggestion(props: Props) {
  const access = { admin: usePermission('admin'), dispatch: usePermission('dispatch'), receive: usePermission('receive') }
  const { current, wait, warn, ...instructions } = useInstructions()
  async function submit(instructions: string) {
    const id = ++current.current
    warn('')
    if (lookupPurchase(instructions, props.purchase, access, warn) || lookupTransfer(instructions, props, access, warn)) return
    if (lookupProduction(instructions, props, warn)) return
    if (lookupStock(instructions, props, access, warn) || lookupPlan(instructions, props, access, warn)) return
    if (mentionsProductionReview(instructions)) return warn('Use one batch and a valid stage, expiry or label request.')
    if (!props.open) return warn('Open an existing batch by number to review receiving.')
    wait(true)
    try {
      const result = await reviewBatch(instructions)
      if (current.current === id) accept(props, result, warn)
    } catch (err) {
      if (current.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Plan manually or retry.')
    } finally { if (current.current === id) wait(false) }
  }
  return { ...instructions, submit, access }
}

export function BatchPrompt(props: Props) {
  const { text, busy, error, change, submit, access } = useSuggestion(props)
  const example = access.dispatch ? 'Dispatch 7 units from batch 1' : 'Receive 7 units from batch 1'
  return <div className="order-ai">
    <Prompt task="batch" label="Batch instructions" value={text} busy={busy} change={change}
      submit={submit} placeholder={props.open ? 'Plan 10 bread packets, mfg today, exp +7 days' : example} action="Review suggestion"/>
    <p>Try “{example}” or “{access.receive ? 'Receive purchase' : 'Show batch plan #0001'}”. Review before confirming.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
