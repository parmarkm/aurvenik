import type { Settings } from '../../../shared/settings'
import { billTotals, type MaterialBill } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import {
  latestSuppliers, procurementStatus, type ProcurementEntry, type ProcurementInput, type ProcurementRecord,
} from '../../../shared/procurement'
import type { MaterialBook } from '../api'
import type { PurchaseDraft, PurchaseOrder } from '../purchasing'

export type Kind = PurchaseDraft['action']
export type Document = ProcurementEntry<Kind>
export type Proposal = Extract<ProcurementInput, {action: Kind}>
export type Data = { book: MaterialBook; records: ProcurementRecord[] }
export type Props = Data & {
  settings?: Settings; showBill?: (bill: MaterialBill) => void
  startTab?: Kind
  request?: PurchaseDraft; closeTargetId?: string; showTargetId?: string; lowStock?: boolean
  save: (input: ProcurementInput) => Promise<ProcurementRecord>
  receive: (order: PurchaseOrder) => void; readDocument: () => void; addSupplier: (name?: string) => void
}

export const names = { indent: 'indent', quote: 'quotation', order: 'purchase order' }
const prefix = { indent: 'IND-', quote: 'Q-', order: 'PO-' }

export function label(doc: Document) {
  return prefix[doc.action] + doc.number
}

export function isDocument(record: ProcurementRecord): record is Document {
  return 'lines' in record
}

export function linked({ records }: Data, id?: string) {
  const doc = id && records.find(row => row.operationId === id)
  if (doc && isDocument(doc)) return doc
}

export function currentStatus(data: Data, doc: Document, today: string) {
  const status = procurementStatus(doc, data.records, data.book.bills)
  if (status === 'open' && doc.action === 'quote' && doc.validUntil && doc.validUntil < today) return 'expired'
  return status
}

export function activeSupplier(records: ProcurementRecord[], name: string) {
  return latestSuppliers(records).find(row => row.active && materialKey(row.supplier) === materialKey(name))
}

export function quoteComparison(data: Data, indentId: string, today: string) {
  const quotes = data.records.filter((row): row is ProcurementEntry<'quote'> =>
    row.action === 'quote' && row.indentId === indentId)
  const rows = quotes.map(doc => {
    const status = currentStatus(data, doc, today)
    const eligible = status === 'open' && !!activeSupplier(data.records, doc.supplier)
    return { doc, status, total: billTotals(doc.lines).total, eligible }
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.total - b.total)
  const compare = rows.filter(row => row.eligible).length > 1
  return rows.map(row => ({ ...row, lowest: compare && row.eligible && row.total === rows[0].total }))
}
