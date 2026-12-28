import { useState, type FormEvent } from 'react'
import { advanceMethod } from '../../shared/advances'
import { approveRefund, recordRefund, type RefundCommand, type RefundRow } from '../../shared/advanceRefunds'
import { newId } from '../operation'
import { inr } from '../rupee'

type Props = { row: RefundRow; review: (command: RefundCommand) => void }

function Method({ value, select }: { value: RefundRow['original']['method']; select: (value: RefundRow['original']['method']) => void }) {
  return <label className="workspace-label">Refund method
    <select className="workspace-control" value={value} onChange={e => select(advanceMethod.parse(e.target.value))}>
      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
    </select>
  </label>
}

export function ApproveForm({ row, review }: Props) {
  const [method, select] = useState(row.original.method)
  const [error, explain] = useState('')
  const changed = method !== row.original.method
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const parsed = approveRefund.safeParse({
      id: newId(), action: 'approve', receipt: row.original.id, method,
      reason: form.get('reason'), exception: changed ? form.get('exception') : undefined,
    })
    if (parsed.success) review(parsed.data)
    else explain('Enter a reason for the refund and explain any change of method.')
  }
  return <form className="workspace-stack" onSubmit={submit}>
    <Method value={method} select={select}/>
    <label className="workspace-label">Refund reason<input className="workspace-control" name="reason" required maxLength={200}/></label>
    {changed && <label className="workspace-label">Reason for different method
      <input className="workspace-control" name="exception" required maxLength={200}/>
    </label>}
    {error && <p role="alert">{error}</p>}
    <button className="primary">Review refund approval</button>
  </form>
}

export function RecordForm({ row, review }: Props) {
  const [error, explain] = useState('')
  if (!row.approval) return null
  const { id: approval, amount, method } = row.approval
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reference = String(new FormData(event.currentTarget).get('reference') ?? '').trim()
    const parsed = recordRefund.safeParse({
      id: newId(), action: 'record', receipt: row.original.id, approval,
      ...(reference && { reference }),
    })
    if (parsed.success) review(parsed.data)
    else explain('Use only letters, numbers, dots, slashes, hyphens or underscores in the reference.')
  }
  return <form className="workspace-stack" onSubmit={submit}>
    <p>Approved return {inr(amount)} by {method.toUpperCase()}.</p>
    <label className="workspace-label">Payment reference (optional)
      <input className="workspace-control" name="reference" maxLength={80} autoComplete="off"/>
    </label>
    <button className="primary">Review refund payout</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
