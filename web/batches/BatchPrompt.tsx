import { productionSchedulePrompt } from '../../shared/productionSchedule'
import { useLayoutEffect, useRef, useState } from 'react'
import { requestedPlan } from '../../shared/planCode'
import { ApiError, reviewBatch } from '../api'
import { Prompt } from '../Prompt'
import { snapshot, type Basis, type Suggestion } from './model'
import type { TicketTarget } from './Ticket'

type Props = { lookup: (target: TicketTarget) => boolean; data: Basis; open?: (suggestion: Suggestion) => void }

function accept({ data, open }: Props, suggestion: Suggestion, warn: (message: string) => void) {
  try {
    snapshot(data, suggestion)
    open?.(suggestion)
  } catch { warn('The date, menu or recipe changed. Refresh batches and ask again.') }
}

function lookupPlan(text: string, props: Props, warn: (message: string) => void) {
  const schedule = productionSchedulePrompt(text)
  if (schedule) {
    if (!props.open) warn('Only production staff can update the ready time.')
    else if (!props.lookup({ number: schedule.number, readyAt: schedule.expectedReadyAt })) {
      warn('No plan with this number. Check the saved plans and refresh.')
    }
    return true
  }
  const completion = /^record (\d{1,3}) (?:units|packets) (?:completed|produced) for batch #?(\d{1,10})$/i.exec(text.trim())
  const quantity = completion ? Number(completion[1]) : undefined
  const receipt = /^receive (\d{1,3}) units from batch #?(\d{1,10})$/i.exec(text.trim())
  const request = /^request (\d{1,3}) units from bakery batch #?(\d{1,10})$/i.exec(text.trim())
  const waste = /^report (\d{1,3}) unit[s]? as waste from batch #?(\d{1,10})$/i.exec(text.trim())
  const number = waste ? Number(waste[2]) : request ? Number(request[2]) : receipt ? Number(receipt[2]) : completion ? Number(completion[2]) : requestedPlan(text)
  if (!number) return false
  const target: TicketTarget = { number, quantity }
  if (receipt) target.receiving = Number(receipt[1])
  if (request) Object.assign(target, { section: 'Requests', replenish: Number(request[1]) })
  if (waste) Object.assign(target, { section: 'Waste', waste: Number(waste[1]) })
  if (!props.lookup(target)) warn('No plan with this number. Check the saved plans and refresh.')
  return true
}

function useRequestId() {
  const current = useRef(0)
  useLayoutEffect(() => () => { current.current++ }, [])
  return current
}

function useSuggestion(props: Props) {
  const current = useRequestId()
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  function change(value: string) {
    current.current++
    set(value)
    wait(false)
    warn('')
  }
  async function submit(instructions: string) {
    const id = ++current.current
    warn('')
    if (lookupPlan(instructions, props, warn)) return
    if (!props.open) return warn('Open an existing batch by number to review receiving.')
    wait(true)
    try {
      const result = await reviewBatch(instructions)
      if (current.current === id) accept(props, result, warn)
    } catch (err) {
      if (current.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Plan manually or retry.')
    } finally { if (current.current === id) wait(false) }
  }
  return { text, busy, error, change, submit }
}

export function BatchPrompt(props: Props) {
  const { text, busy, error, change, submit } = useSuggestion(props)
  return <div className="order-ai">
    <Prompt task="batch" label="Batch instructions" value={text} busy={busy} change={change}
      submit={submit} placeholder="Plan 10 bread packets, mfg today, exp +7 days" action="Review suggestion"/>
    <p>Review the packet count and dates, or try “Show batch plan #0001”.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
