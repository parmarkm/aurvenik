import type { MaterialBill } from '../../../shared/materialBills'
import { procurementStatus, remainingOrderLines, type ProcurementRecord } from '../../../shared/procurement'
import type { DocumentDraft } from '../../../shared/purchaseDocument'
import type { PurchaseOrder } from '../purchasing'
import { blankLine, invoiceDay, startDraft, type Draft, type Target } from './billDraft'

export type ProcurementContext = { records: ProcurementRecord[]; bills: MaterialBill[] }

export function openOrders({ records, bills }: ProcurementContext) {
  return records.filter((row): row is PurchaseOrder => row.action === 'order'
    && ['open', 'partial'].includes(procurementStatus(row, records, bills)))
}

function toLine(line: DocumentDraft['lines'][number]) {
  return {
    ...blankLine(line.code), quantity: String(line.quantity), lot: line.lot ?? '', expiry: line.expiry ?? '',
    amount: line.amount ? (line.amount / 100).toFixed(2) : '', tax: line.tax === undefined ? '' : (line.tax / 100).toFixed(2),
  }
}

export function applyOrder(draft: Draft, order: PurchaseOrder, bills: MaterialBill[]) {
  const lines = remainingOrderLines(order, bills).map(toLine)
  return { ...draft, supplier: order.supplier, orderId: order.operationId, lines }
}

export function invoiceDraft(target: Target | undefined, context: ProcurementContext): Draft {
  const initial = startDraft(invoiceDay(Date.now()), target)
  const source = target?.document
  if (source) return {
    supplier: source.supplier ?? '', invoiceNumber: source.reference ?? '', invoiceDate: source.date ?? '',
    lines: source.lines.length ? source.lines.map(toLine) : initial.lines,
  }
  const order = openOrders(context).find(row => row.operationId === target?.orderId)
  return order ? applyOrder(initial, order, context.bills) : { ...initial, orderId: target?.orderId }
}

export { compareInvoice } from '../../../shared/procurement'
