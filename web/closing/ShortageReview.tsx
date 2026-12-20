import { useRef, useState } from 'react'
import type { ShortageDecision, ShortageReport } from '../../shared/shortages'
import { ApiError, decideShortage } from '../api'
import { newId } from '../operation'

export type ReviewControls = { busy: boolean; setBusy: (value: boolean) => void; reload: () => void }
type Props = ReviewControls & {
  report: ShortageReport
  decision: ShortageDecision['decision']
  initialQuantity?: number
  initialReason?: string
  cancel: () => void
}

function useDecision({ busy, setBusy, reload, cancel }: Props) {
  const lock = useRef(false)
  const [error, warn] = useState('')
  const [pending, retry] = useState<ShortageDecision>()
  async function save(input: ShortageDecision) {
    if (busy || lock.current) return
    lock.current = true
    setBusy(true)
    warn('')
    try {
      await decideShortage(input)
      cancel()
      reload()
    } catch (cause) {
      const rejected = cause instanceof ApiError && cause.status < 500
      retry(rejected ? undefined : input)
      warn(rejected ? cause.message : 'Save unconfirmed. Retry the same decision or refresh stock shortages to check the result.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { error, pending, save }
}

function FoundQuantity({ total, value, change, disabled }: {
  total: number; value: string; change: (value: string) => void; disabled: boolean
}) {
  return <label className="workspace-label">Units found
    <input autoFocus className="workspace-control" type="number" min={1} max={total} step={1} required disabled={disabled}
      value={value} onChange={event => change(event.target.value)}/>
  </label>
}

function ReviewReason({ focus, reason, change, disabled }: {
  focus: boolean; reason: string; change: (value: string) => void; disabled: boolean
}) {
  return <label className="workspace-label">Review reason
    <textarea autoFocus={focus} className="workspace-control" rows={2} maxLength={240} required value={reason}
      onChange={event => change(event.target.value)} disabled={disabled}/>
  </label>
}

function impact({ report, decision }: Props, found: number) {
  const quantity = report.quantity + (report.quantity === 1 ? ' unit' : ' units')
  if (decision === 'missing') return 'Deduct ' + quantity + ' from ' + report.location + ' stock as missing. Waste totals stay unchanged.'
  if (!found) return 'Enter how many of the ' + quantity + ' you located at the ' + report.location + '.'
  const remaining = report.quantity - found
  const next = remaining ? ' Keep ' + remaining + ' on hold for review.' : ''
  const units = found === 1 ? '1 unit' : found + ' units'
  return 'Release the hold on ' + units + ' at the ' + report.location + '.' + next + ' Reservations, waste and expiry still apply.'
}

function useFoundQuantity({ report, decision, initialQuantity }: Props) {
  const ask = decision === 'found' && report.quantity > 1
  const [value, change] = useState(String(initialQuantity ?? ''))
  const parsed = Number(value)
  const valid = Number.isInteger(parsed) && parsed > 0 && parsed <= report.quantity
  return { ask, value, change, quantity: ask ? (valid ? parsed : 0) : report.quantity }
}

export function ShortageReview(props: Props) {
  const { report, decision, busy, cancel } = props
  const [reason, change] = useState(props.initialReason ?? '')
  const { error, pending, save } = useDecision(props)
  const found = useFoundQuantity(props)
  const blocked = !found.quantity || (decision === 'missing' && !!report.conflict)
  const confirm = decision === 'found' ? 'Confirm found stock' : 'Confirm stock loss'
  function submit() {
    const foundQuantity = found.ask ? found.quantity : undefined
    void save(pending ?? { number: report.number, operationId: newId(), reason: reason.trim(), decision, foundQuantity })
  }
  return <div className="shortage-review">
    <p>{impact(props, found.quantity)}</p>
    {found.ask && <FoundQuantity total={report.quantity} {...found} disabled={busy || !!pending}/>}
    <ReviewReason focus={!found.ask} reason={reason} change={change} disabled={busy || !!pending}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="workspace-fields">
      {!pending && <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancel</button>}
      <button type="button" className="primary" onClick={submit} disabled={busy || !reason.trim() || (blocked && !pending)}>
        {busy ? 'Saving…' : pending ? 'Retry decision' : confirm}
      </button>
    </div>
  </div>
}
