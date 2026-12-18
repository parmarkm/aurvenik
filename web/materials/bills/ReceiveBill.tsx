import { useState } from 'react'
import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { Modal } from '../../Modal'
import { usePosting } from './usePosting'
import { InvoiceCheck, checkInvoice } from './InvoiceCheck'
import { invoiceDraft, type ProcurementContext } from './orderMatch'
import { type Target, restoredDraft } from './billDraft'
import { BillEditor } from './BillEditor'
import { BillSummary } from './BillSummary'
import { pendingPurchaseBill, postPurchaseBill } from './pending'

type Props = {
  context: ProcurementContext; items: MaterialItem[]; target?: Target; close: () => void; saved: (bill: MaterialBill) => void
}

function useInvoice({ target, saved, context }: Props) {
  const { busy, error, pending, submit, reset } = usePosting({
    saved, restore: pendingPurchaseBill, post: postPurchaseBill,
    unconfirmed: 'Receipt unconfirmed. Retry this bill before posting another delivery.',
  })
  const [bill, check] = useState(pending)
  const [draft, edit] = useState(() => pending ? restoredDraft(pending) : invoiceDraft(target, context))
  const [accepted, accept] = useState(false)
  return { busy, error, pending, submit, reset, bill, check, draft, edit, accepted, accept }
}

export function ReceiveBill(props: Props) {
  const { items, target, close, context } = props
  const { busy, error, pending, submit, reset, bill, check, draft, edit, accepted, accept } = useInvoice(props)
  if (!bill) return <Modal key="entry" title="New purchase bill" close={close}>
    {target?.document && <p className="workspace-status">Imported draft · Check the supplier, dates, quantities, tax and lots before accepting.</p>}
    <BillEditor context={context} draft={draft} edit={edit} check={check} cancel={close} items={items}/>
  </Modal>
  const result = checkInvoice(bill, context, target?.document?.total)
  const blocked = !pending && (typeof result === 'string' || (result.review && !accepted))
  const command = !pending && accepted && typeof result !== 'string' && result.changes.length
    ? { ...bill, varianceAccepted: true as const } : bill
  return <Modal key="review" title="Review purchase bill" close={busy ? undefined : close}>
    <BillSummary bill={bill} items={items}/>
    {!pending && <InvoiceCheck result={result} accepted={accepted} ready={accept}/>}
    <p>{pending ? 'A previous submission needs verification. Retry with the original reference.' :
      'Check these quantities against the delivery. Posting adds each line to stock.'}</p>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={() => { reset(); accept(false); check(undefined) }}>Edit bill</button>}
      <button className="primary" disabled={busy || blocked} onClick={() => void submit(pending ?? command)}>
        {busy ? 'Posting…' : pending ? 'Retry bill' : 'Post bill and receive stock'}
      </button>
    </div>
  </Modal>
}
