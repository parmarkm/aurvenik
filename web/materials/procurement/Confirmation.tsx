import { useRef, useState } from 'react'
import { procurementConflict, procurementSchema, type ProcurementInput, type ProcurementRecord } from '../../../shared/procurement'
import { Modal } from '../../Modal'
import { newId } from '../../operation'
import { invoiceDay } from '../bills/billDraft'
import { start } from './draft'
import { DocumentEditor } from './DocumentEditor'
import { label, names, type Document, type Proposal, type Props } from './model'
import { PurchaseDocument } from './PurchaseDocument'
import type { PurchaseDraft } from '../purchasing'

type Handler = { data: Props; cancel: () => void; saved: (record: ProcurementRecord) => void }
type Close = Extract<ProcurementInput, { action: 'close' }>
type Editing = Handler & { initial: PurchaseDraft; hint?: string; manager: boolean }
type Confirm = Handler & { input: Proposal | Close; doc: Document | Proposal; back: () => void }

function useSave({ data, input, saved }: Confirm) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function confirm() {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      saved(await data.save(input))
    } catch (cause) {
      warn(cause instanceof Error ? cause.message : 'Save unconfirmed. Retry this document.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { busy, error, confirm }
}

function Confirmation(props: Confirm) {
  const { data, input, doc, back, cancel } = props
  const { busy, error, confirm } = useSave(props)
  const action = input.action === 'order' ? 'Issue PO' : input.action === 'close' ? 'Confirm close' : 'Confirm ' + names[input.action]
  return <Modal title={'Review ' + names[doc.action]} close={busy ? undefined : cancel}>
    <PurchaseDocument data={data} doc={doc}/>
    {input.action === 'close' ? <p className="workspace-error">Close this document · {input.reason}</p> :
      <p>Stock changes only when the delivery is accepted on a purchase bill.</p>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={back}>Edit</button>
      <button className="primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Saving…' : action}</button>
    </div>
  </Modal>
}

export function NewDocument(props: Editing) {
  const { data, initial, cancel } = props
  const [draft, edit] = useState(() => start(initial, data, invoiceDay(Date.now())))
  const [preview, check] = useState<Proposal>()
  if (preview) return <Confirmation {...props} doc={preview} input={preview} back={() => check(undefined)}/>
  return <Modal title={'New ' + names[draft.action]} close={cancel}>
    <DocumentEditor {...props} draft={draft} edit={edit} check={check}/>
  </Modal>
}

const effects = {
  indent: 'Closing the indent also closes its unused quotations.',
  quote: 'This quotation can no longer be used to issue a PO.',
  order: 'This cancels any outstanding quantity. Accepted stock and invoices stay on record.',
}

export function CloseDocument(props: Handler & { doc: Document; reason?: string }) {
  const { doc, data, cancel } = props
  const [reason, change] = useState(props.reason ?? '')
  const [preview, check] = useState<Close>()
  const [error, warn] = useState('')
  function review() {
    const input: Close = { action: 'close', targetId: doc.operationId, operationId: newId(), reason: reason.trim() }
    if (!procurementSchema.safeParse(input).success) return warn('Enter a reason in one line of up to 200 characters.')
    const conflict = procurementConflict(input, data.records, data.book.bills, invoiceDay(Date.now()))
    if (conflict) return warn(conflict)
    check(input)
  }
  if (preview) return <Confirmation {...props} input={preview} back={() => check(undefined)}/>
  return <Modal title={'Close ' + label(doc)} close={cancel}>
    <p>{effects[doc.action]}</p>
    <label className="workspace-label">Reason for closing
      <input required className="workspace-control" value={reason} maxLength={200} onChange={e => change(e.target.value)}/>
    </label>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <button className="primary" onClick={review}>Review closure</button>
  </Modal>
}
