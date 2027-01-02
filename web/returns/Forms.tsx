import type { FormEvent } from 'react'
import { returnAllowed, type ReturnAction, type ReturnRequest, type ReturnView } from '../../shared/returns'
import { useStaff } from '../StaffGate'
import { inr } from '../rupee'
import { outcomes, reasons } from './Sale'

type Props = {
  view: ReturnView
  action: ReturnAction
  busy: boolean
  prepare: (action: ReturnRequest['action'], fields: FormData) => void
}

function Approval({ view, busy }: Pick<Props, 'view' | 'busy'>) {
  return <>
    <h2>Approve full return</h2>
    <p>Stop any open preparation with the kitchen. Keep returned food off sale and use the waste procedure for disposal.</p>
    <label className="workspace-label">Reason
      <select className="workspace-control" required name="reason" defaultValue="">
        <option value="" disabled>Choose a reason</option>
        {Object.entries(reasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="workspace-label">Items returned
      <select className="workspace-control" required name="disposition" defaultValue="">
        <option value="" disabled>Choose what happened</option>
        {Object.entries(outcomes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <button className="primary" disabled={busy}>Review credit · {inr(view.total)}</button>
  </>
}

function Payout({ view, busy }: Pick<Props, 'view' | 'busy'>) {
  return <>
    <h2>Record refund</h2>
    <p>Check payment evidence with the Owner. Only one person should return the money using the original payment split.</p>
    {(view.tender.upi > 0 || view.tender.card > 0) && <label className="workspace-label">Digital reference
      <input className="workspace-control" required name="reference" autoComplete="off" maxLength={80}/>
    </label>}
    <button className="primary" disabled={busy}>Review payout · {inr(view.total)}</button>
  </>
}

export function Forms({ view, action, busy, prepare }: Props) {
  const role = useStaff().user?.role
  if (view.payout) return null
  const step = view.approval ? 'record' : 'approve'
  if (step === 'approve' && (action === 'record' || !returnAllowed(role, step))) {
    return <p className="workspace-status">Owner approval is required before a payout.</p>
  }
  if (step === 'record' && action === 'approve') {
    return <p className="workspace-status">Already approved. Check the receipt to review the payout.</p>
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    prepare(step, new FormData(event.currentTarget))
  }
  return <form className="workspace-card workspace-stack" onSubmit={submit}>
    {step === 'approve' ? <Approval view={view} busy={busy}/> : <Payout view={view} busy={busy}/>}
  </form>
}
