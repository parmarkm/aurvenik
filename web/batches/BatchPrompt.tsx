import { advicePrompt, mentionsAdvice, type AdviceRequest } from '../../shared/advice/prompt'
import { lookupTransfer } from './lookupTransfer'
import type { BatchPlan } from '../../shared/batches'
import { lookupReceiving } from './lookupReceiving'
import type { PurchaseState } from './usePurchase'
import { expiredTransferExamples, mentionsExpiredTransfer, stockPrompt } from '../../shared/stockPrompt'
import { stockTarget } from './stockTarget'
import { batchAction, type BatchAction } from '../../shared/batchAction'
import { useDuty, usePermission } from '../StaffGate'
import { mentionsProductionReview, productionPrompt } from '../../shared/productionPrompt'
import { productionSchedulePrompt } from '../../shared/productionSchedule'
import { useLayoutEffect, useRef, useState } from 'react'
import { requestedPlan } from '../../shared/planCode'
import { ApiError, reviewBatch } from '../api'
import { Prompt } from '../Prompt'
import { matchingRecipe, type Basis, type Suggestion } from './model'
import type { TicketTarget } from './Ticket'

type Props = {
  lookup: (target: TicketTarget) => string | undefined
  plans: BatchPlan[]
  showQueue: () => void
  showProducts: () => void
  data: Basis
  purchase: PurchaseState
  open?: (suggestion: Suggestion) => void
  advice?: (selection: AdviceRequest) => void
}

function accept({ data, open }: Props, suggestion: Suggestion, warn: (message: string) => void) {
  try {
    matchingRecipe(data, suggestion)
    open?.(suggestion)
  } catch { warn('The date, menu or recipe changed. Refresh batches and ask again.') }
}

type Access = { reviewStock: boolean; dispatch: boolean; receive: boolean }

function actionTarget({ action, quantity, number }: BatchAction): TicketTarget {
  switch (action) {
    case 'output': return { number, quantity }
    case 'dispatch': return { number, dispatching: quantity }
    case 'receive': return { number, receiving: quantity }
    case 'request': return { number, section: 'Requests', replenish: quantity }
    case 'waste': return { number, section: 'Waste', waste: quantity }
  }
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

function lookupAdvice(text: string, open: Props['advice'], warn: (message: string) => void) {
  const request = advicePrompt(text)
  if (!request && !mentionsAdvice(text)) return false
  if (!open) warn('Only production staff can see production advice.')
  else if (!request) warn('Try “Show production advice for Butter Croissant with a sales target of 14”. Use a whole number from 0 to 9,999.')
  else open(request)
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
    const error = props.lookup(requested ? actionTarget(requested) : {
      number, readyAt: schedule?.expectedReadyAt, startQuantity: schedule?.startQuantity,
      stage: schedule?.stage, shortageReason: schedule?.shortageReason,
    })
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
  const access = { reviewStock: usePermission('reviewStock'), dispatch: usePermission('dispatch'), receive: usePermission('receive') }
  const receive = useDuty('productReceipt')
  const advice = usePermission('production') ? props.advice : undefined
  const { current, wait, warn, ...instructions } = useInstructions()
  async function submit(instructions: string) {
    const id = ++current.current
    warn('')
    if (lookupAdvice(instructions, advice, warn)) return
    if (lookupReceiving(instructions, props, receive, warn) || lookupTransfer(instructions, props, access, warn)) return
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
  return { ...instructions, submit, receive, dispatch: useDuty('dispatch') }
}

export function BatchPrompt(props: Props) {
  const { text, busy, error, change, submit, dispatch, receive } = useSuggestion(props)
  const example = dispatch ? 'Dispatch 7 units from batch 1' : receive ? 'Receive 7 units from batch 1' : 'Show dispatches for batch 1'
  return <div className="order-ai">
    <Prompt task="batch" label="Batch instructions" value={text} busy={busy} change={change}
      submit={submit} placeholder={props.open ? 'Plan 10 bread packets, mfg today, exp +7 days' : example} action="Review suggestion"/>
    <p>Try “{example}” or “{receive ? 'Receive resale product' : 'Show batch plan #0001'}”. Review before confirming.</p>
    {props.advice && <p>For production advice, ask “What should I bake today?”</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}
