import { advances, deliveries, payableRows, type PayableBook, type PayableRow } from '../../shared/payables'
import { latestSuppliers } from '../../shared/procurement'
import { formatQuantity, fromLegacy } from '../../shared/supply'
import { sameName, type Bill, type Intent } from './navigation'

export function sources(book: PayableBook) {
  const rows = payableRows(book), paidAhead = advances(book), lots = deliveries(book)
  const directory = latestSuppliers(book.suppliers)
  const labels = [...directory, ...rows.map(row => row.bill), ...paidAhead, ...lots].map(row => row.supplier)
  const names = labels.filter((name, i) => labels.findIndex(other => sameName(name, other)) === i)
  return { rows, paidAhead, lots, names: names.sort(), directory }
}

export function invoiceOptions(book: PayableBook, intent: Intent) {
  const list = payableRows(book).filter(row => row.posted === (intent.action !== 'postBill')
    && (!intent.supplier || sameName(row.bill.supplier, intent.supplier)))
  const matches = list.filter(({ bill }) => intent.billId ? bill.operationId === intent.billId :
    !!intent.invoiceNumber && sameName(bill.invoiceNumber, intent.invoiceNumber))
  return { list, selected: matches.length === 1 ? matches[0] : undefined }
}

export function terms(book: PayableBook, bill: Bill) {
  const supplier = latestSuppliers(book.suppliers).find(r => sameName(r.supplier, bill.supplier))
  const source = book.supply.find(r => r.operationId === bill.operationId)?.change
  const gstin = source?.action === 'invoice' ? source.gstin : undefined
  const days = supplier?.creditDays
  return { days, gstin: gstin ?? supplier?.gstin }
}

export function lineLabel(line: Bill['lines'][number]) {
  const quantity = formatQuantity(fromLegacy(line.quantity, line.kind), line.kind)
  return [line.code, line.name, line.lot, quantity].filter(Boolean).join(' · ')
}

export function selectLine(row: PayableRow, intent: Intent) {
  if (intent.receiptId) return row.bill.lines.find(line => line.receiptId === intent.receiptId)
  const requested = intent.line ?? (row.bill.lines.length === 1 ? 1 : 0)
  return row.bill.lines[requested - 1]
}
