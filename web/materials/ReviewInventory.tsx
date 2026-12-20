import { useState, type FormEvent } from 'react'
import { measuredInventorySchema, type InventoryInput, type MaterialLot } from '../../shared/inventory'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { ReportDetails } from './MaterialHistory'
import type { StockLot } from './stockBook'
import { materialQuantity, sameMaterial, signed, type Draft, type DecisionDraft, type ReportDraft } from './stockAction'

type Props = {
  lots: StockLot[]
  sites?: MaterialLot[]
  revision: string
  busy: boolean
  close: () => void
  save: (input: InventoryInput) => void
}

function Decision({ draft, busy, save, revision, close, lots }: Props & { draft: DecisionDraft }) {
  const { action, report } = draft
  const approve = action === 'approve'
  const effect = report.action === 'dispose' ? 'Deduct the reported quantity and authorize disposal.' :
    'Apply the difference at the time of the count. Later movements stay recorded.'
  return <Modal title={approve ? 'Approve report' : 'Reject report'} close={busy ? undefined : close}>
    <ReportDetails report={report} lots={lots}/>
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

function LotChoice({ draft, lots, sites = [] }: Pick<FormProps, 'draft' | 'lots' | 'sites'>) {
  const choices = lots.filter(lot => lot.remaining > 0 && sameMaterial(lot.line, draft.balance))
  if (!choices.length && !sites.length) return null
  return <label className="workspace-label">Supplier lot
    <select name="receiptId" className="workspace-control">
      <option value="">Automatic · earliest expiry first</option>
      {sites.map(lot => <option key={lot.receiptId} value={lot.receiptId}>
        Site lot {lot.lot} · {lot.code} · {materialQuantity(lot.remaining, draft.balance.kind)}
        {lot.expired ? ' · expired' : lot.expiry && ' · ' + lot.expiry}
      </option>)}
      {choices.map(({ line, bill, remaining, expired }) => <option key={line.receiptId} value={line.receiptId}>
        {bill.supplier} · {bill.invoiceNumber} · {line.lot ?? 'No lot'} · {materialQuantity(remaining, line.kind)}
        {expired ? ' · expired' : line.expiry && ' · ' + line.expiry}
      </option>)}
    </select>
  </label>
}

function Fields({ draft, busy, submit, close, lots, sites }: Pick<FormProps, 'draft' | 'busy' | 'close' | 'lots' | 'sites'> & {
  submit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const { kind, onHand } = draft.balance
  const count = draft.action === 'count'
  const [quantity, change] = useState(draft.quantity)
  return <form className="workspace-stack" onSubmit={submit}>
    <label className="workspace-label">{count ? 'Physical count' : 'Disposal quantity'} ({kind === 'ingredient' ? 'g' : 'units'})
      <input name="quantity" className="workspace-control" type="number" step={kind === 'ingredient' ? 0.001 : 1} required disabled={busy}
        min={count ? 0 : kind === 'ingredient' ? 0.001 : 1} max={count ? 100000000 : Math.min(onHand, 100000000)}
        value={quantity} onChange={event => change(event.target.value)}/>
    </label>
    {count && quantity && <p>Difference {signed(Number(quantity) - onHand, kind)}</p>}
    {!count && <LotChoice draft={draft} lots={lots} sites={sites}/>}
    <label className="workspace-label">Reason
      <input name="reason" className="workspace-control" required disabled={busy} maxLength={200} defaultValue={draft.reason}/>
    </label>
    <p>{count ? 'Missing stock is held until the owner or executive chef reviews the count.' :
      'Set this quantity aside. Only discard it after owner or executive chef approval.'}</p>
    <div className="actions material-actions">
      <button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : count ? 'Confirm count' : 'Confirm disposal report'}</button>
    </div>
  </form>
}

function Report(props: FormProps) {
  const [error, warn] = useState('')
  const { draft, revision, busy, close, save } = props
  const { kind, name, onHand, expired } = draft.balance
  const count = draft.action === 'count'
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const input = measuredInventorySchema.safeParse({
      operationId: newId(), revision, kind, name, action: draft.action,
      ...(form.get('receiptId') && { receiptId: form.get('receiptId') }),
      quantity: Number(form.get('quantity')), reason: form.get('reason'),
    })
    if (!input.success) return warn('Check the quantity and enter a reason.')
    save(input.data)
  }
  return <Modal title={count ? 'Count stock' : 'Report disposal'} close={busy ? undefined : close}>
    <div className="material-record"><strong>{name} · {kind}</strong>
      <p>{materialQuantity(onHand, kind)} on hand{expired ? ' · ' + materialQuantity(expired, kind) + ' expired' : ''}</p>
    </div>
    <Fields {...props} submit={submit}/>
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </Modal>
}

export function ReviewInventory({ draft, ...props }: Props & { draft: Draft }) {
  return 'report' in draft ? <Decision {...props} draft={draft}/> : <Report {...props} draft={draft}/>
}
