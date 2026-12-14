import { useState, type FormEvent } from 'react'
import { inventorySchema, type InventoryInput } from '../../shared/inventory'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { ReportDetails } from './MaterialHistory'
import { materialQuantity, signed, type Draft, type DecisionDraft, type ReportDraft } from './stockAction'

type Props = {
  revision: string
  busy: boolean
  close: () => void
  save: (input: InventoryInput) => void
}

function Decision({ draft, busy, save, revision, close }: Props & { draft: DecisionDraft }) {
  const { action, report } = draft
  const approve = action === 'approve'
  const effect = report.action === 'dispose' ? 'Deduct the reported quantity and authorize disposal.' :
    'Apply the difference at the time of the count. Later movements stay recorded.'
  return <Modal title={approve ? 'Approve report' : 'Reject report'} close={busy ? undefined : close}>
    <ReportDetails report={report}/>
    <p>{approve ? effect : 'Keep the recorded balance and release any stock held for this report.'}</p>
    <div className="actions material-actions">
      <button className="secondary" disabled={busy} onClick={close}>Cancel</button>
      <button className="primary" disabled={busy}
        onClick={() => save({ action, operationId: newId(), revision, reportId: report.operationId })}>
        {busy ? 'Saving…' : approve ? 'Confirm approval' : 'Confirm rejection'}
      </button>
    </div>
  </Modal>
}

type FormProps = Props & { draft: ReportDraft }

function Fields({ draft, busy, submit, close }: Pick<FormProps, 'draft' | 'busy' | 'close'> & {
  submit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const { kind, available, onHand } = draft.balance
  const count = draft.action === 'count'
  const [quantity, change] = useState(draft.quantity)
  return <form className="workspace-stack" onSubmit={submit}>
    <label className="workspace-label">{count ? 'Physical count' : 'Disposal quantity'} ({kind === 'ingredient' ? 'g' : 'units'})
      <input name="quantity" className="workspace-control" type="number" step={1} required disabled={busy}
        min={count ? 0 : 1} max={count ? 100000000 : Math.min(available, 100000000)}
        value={quantity} onChange={event => change(event.target.value)}/>
    </label>
    {count && quantity && <p>Difference {signed(Number(quantity) - onHand, kind)}</p>}
    <label className="workspace-label">Reason
      <input name="reason" className="workspace-control" required disabled={busy} maxLength={200} defaultValue={draft.reason}/>
    </label>
    <p>{count ? 'Missing stock is held until an admin reviews the count.' :
      'Set this quantity aside. Wait for admin approval before discarding it.'}</p>
    <div className="actions material-actions">
      <button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : count ? 'Confirm count' : 'Confirm disposal report'}</button>
    </div>
  </form>
}

function Report(props: FormProps) {
  const [error, warn] = useState('')
  const { draft, revision, busy, close, save } = props
  const { kind, name, onHand, available } = draft.balance
  const count = draft.action === 'count'
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const input = inventorySchema.safeParse({
      operationId: newId(), revision, kind, name, action: draft.action,
      quantity: Number(form.get('quantity')), reason: form.get('reason'),
    })
    if (!input.success) return warn('Check the quantity and enter a reason.')
    save(input.data)
  }
  return <Modal title={count ? 'Count stock' : 'Report disposal'} close={busy ? undefined : close}>
    <div className="material-record"><strong>{name} · {kind}</strong>
      <p>{materialQuantity(count ? onHand : available, kind)} {count ? 'on hand' : 'available'}</p>
    </div>
    <Fields {...props} submit={submit}/>
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </Modal>
}

export function ReviewInventory({ draft, ...props }: Props & { draft: Draft }) {
  return 'report' in draft ? <Decision {...props} draft={draft}/> : <Report {...props} draft={draft}/>
}
