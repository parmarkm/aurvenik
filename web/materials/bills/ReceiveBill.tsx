import { useState } from 'react'
import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { Modal } from '../../Modal'
import { usePosting } from './usePosting'
import { type Target, invoiceDay, restoredDraft, startDraft } from './billDraft'
import { BillEditor } from './BillEditor'
import { BillSummary } from './BillSummary'
import { pendingPurchaseBill, postPurchaseBill } from './pending'

type Props = {
  items: MaterialItem[]; target?: Target; close: () => void; saved: (bill: MaterialBill) => void
}

export function ReceiveBill({ items, target, close, saved }: Props) {
  const { busy, error, pending, submit, reset } = usePosting({
    saved, restore: pendingPurchaseBill, post: postPurchaseBill,
    unconfirmed: 'Receipt unconfirmed. Retry this bill before posting another delivery.',
  })
  const [bill, check] = useState(pending)
  const [draft, edit] = useState(() => pending ? restoredDraft(pending) : startDraft(invoiceDay(Date.now()), target))
  if (!bill) return <Modal key="entry" title="New purchase bill" close={close}>
    <BillEditor draft={draft} edit={edit} check={check} cancel={close} items={items}/>
  </Modal>
  return <Modal key="review" title="Review purchase bill" close={busy ? undefined : close}>
    <BillSummary bill={bill} items={items}/>
    <p>{pending ? 'A previous submission needs verification. Retry with the original reference.' :
      'Check these quantities against the delivery. Posting adds each line to stock.'}</p>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={() => { reset(); check(undefined) }}>Edit bill</button>}
      <button className="primary" disabled={busy} onClick={() => void submit(bill)}>
        {busy ? 'Posting…' : pending ? 'Retry bill' : 'Post bill and receive stock'}
      </button>
    </div>
  </Modal>
}
