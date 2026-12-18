import { useRef, useState } from 'react'
import type { BillInput, MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { Modal } from '../../Modal'
import { ApiError } from '../../api'
import { type Target, restoredDraft, startDraft } from './billDraft'
import { BillEditor } from './BillEditor'
import { BillSummary } from './BillSummary'
import { pendingPurchaseBill, postPurchaseBill } from './pending'

type Props = {
  items: MaterialItem[]; target?: Target; close: () => void; saved: (bill: MaterialBill) => void
}

function usePosting(saved: Props['saved']) {
  const [pending, setPending] = useState(pendingPurchaseBill)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const posting = useRef(false)
  async function submit(input: BillInput) {
    if (posting.current) return
    posting.current = true
    wait(true)
    warn('')
    try {
      const result = await postPurchaseBill(input)
      saved(result)
    } catch (cause) {
      const uncertain = pendingPurchaseBill()
      setPending(uncertain)
      if (uncertain) warn('Receipt unconfirmed. Retry this bill before posting another delivery.')
      else warn(cause instanceof ApiError ? cause.message : 'Allow browser storage to protect this delivery before posting.')
    } finally {
      posting.current = false
      wait(false)
    }
  }
  return { busy, error, pending, submit, reset: () => warn('') }
}

export function ReceiveBill({ items, target, close, saved }: Props) {
  const { busy, error, pending, submit, reset } = usePosting(saved)
  const [bill, check] = useState(pending)
  const [draft, edit] = useState(() => {
    if (pending) return restoredDraft(pending)
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)
    return startDraft(today, target)
  })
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
