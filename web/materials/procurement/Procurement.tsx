import { useState } from 'react'
import type { ProcurementRecord } from '../../../shared/procurement'
import { Modal } from '../../Modal'
import { usePermission } from '../../StaffGate'
import type { PurchaseDraft } from '../purchasing'
import { CloseDocument, NewDocument } from './Confirmation'
import { DocumentDetails } from './DocumentDetails'
import { shortfalls } from './lowStock'
import { isDocument, label, linked, type Document, type Kind, type Props } from './model'
import { PurchaseRegister } from './PurchaseRegister'
import './procurement.css'

type Dialog = { initial: PurchaseDraft; hint?: string } | { doc: Document; closing?: boolean; reason?: string } | { message: string }

function lowStock(data: Props): Dialog {
  const lines = shortfalls(data)
  if (!lines.length) return { message: 'No uncovered low stock. Check reorder levels and outstanding indents and orders.' }
  const subset = lines.length > 100 ? 'Showing the first 100 of ' + lines.length + ' materials. ' : ''
  return {
    initial: { action: 'indent', lines: lines.slice(0, 100) },
    hint: subset + 'Suggested quantities cover the gap to the reorder level after open indents and orders. Check or fill each quantity.',
  }
}

function initialDialog(data: Props): Dialog | undefined {
  if (data.lowStock) return lowStock(data)
  if (data.request) return {
    initial: data.request,
    hint: data.request.action === 'indent' ? 'Check the materials and quantities before saving.' :
      'Check the supplier, quantities, dates and prices against your request.',
  }
  const id = data.closeTargetId ?? data.showTargetId
  if (!id) return
  const doc = linked(data, id)
  return doc ? { doc, closing: !!data.closeTargetId, reason: data.closeReason } : { message: 'Document not found. Refresh Inventory management and check the number.' }
}

type Interaction = {
  data: Props; dialog: Dialog; show: (state?: Dialog) => void; manager: boolean
  saved: (record: ProcurementRecord) => void
}

function PurchaseDialog({ data, dialog, show, manager, saved }: Interaction) {
  const handlers = { data, manager, saved, cancel: () => show(undefined) }
  const restricted = 'initial' in dialog ? dialog.initial.action === 'order' : 'doc' in dialog && dialog.closing
  if ('message' in dialog || (restricted && !manager)) {
    return <Modal title="Purchasing" close={handlers.cancel}>
      <p role="alert">{'message' in dialog ? dialog.message : 'Only the owner or executive chef can issue orders or close documents.'}</p>
    </Modal>
  }
  if ('initial' in dialog) return <NewDocument {...handlers} {...dialog}/>
  if (dialog.closing) return <CloseDocument {...handlers} doc={dialog.doc} reason={dialog.reason}/>
  return <DocumentDetails {...handlers} doc={dialog.doc} open={doc => show({ doc })}
    create={initial => show({ initial })} startClose={doc => show({ doc, closing: true })}/>
}

function useDialog(props: Props) {
  const [dialog, show] = useState(() => initialDialog(props))
  const selected = dialog && ('initial' in dialog ? dialog.initial.action : 'doc' in dialog && dialog.doc.action)
  const [tab, select] = useState<Kind>(selected || props.startTab || 'indent')
  const [message, notify] = useState('')
  const [last, remember] = useState<ProcurementRecord>()
  const records = last && !props.records.some(row => row.operationId === last.operationId) ? [last, ...props.records] : props.records
  function saved(record: ProcurementRecord) {
    remember(record)
    if (isDocument(record)) {
      select(record.action)
      notify(label(record) + ' saved.')
      show({ doc: record })
    } else {
      show(undefined)
      notify('Document closed.')
    }
  }
  return { dialog, show, saved, data: { ...props, records }, message, tab, select }
}

export function Procurement(props: Props) {
  const manager = usePermission('reviewStock')
  const state = useDialog(props)
  const { data, dialog, show, tab, message } = state
  return <section className="workspace-stack" aria-label="Material purchasing">
    {message && <p className="workspace-status" role="status">{message}</p>}
    <PurchaseRegister {...state} manager={manager} open={doc => show({ doc })}
      create={() => show({ initial: { action: tab } })} low={() => show(lowStock(data))}/>
    {dialog && <PurchaseDialog {...state} manager={manager} dialog={dialog}/>}
  </section>
}
