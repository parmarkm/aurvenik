import { billReferenceKey, type MaterialBill } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import type { Target } from './billDraft'

export function searchBills(bills: MaterialBill[], search: string) {
  const query = materialKey(search)
  if (!query) return bills
  return bills.filter(bill => {
    if (billReferenceKey(bill.invoiceNumber).includes(billReferenceKey(search))) return true
    if ([bill.supplier, bill.invoiceDate, bill.receivedBy].some(value => materialKey(value).includes(query))) return true
    return bill.lines.some(line => [line.name, line.code, line.lot ?? ''].some(value => materialKey(value).includes(query)))
  })
}

// A print suggestion must identify a single saved invoice before opening a preview.
export function selectBill(bills: MaterialBill[], target?: Target) {
  if (target?.action !== 'print') return
  const invoice = billReferenceKey(target.invoiceNumber ?? target.search ?? '')
  if (!invoice) return
  const rows = bills.filter(bill =>
    billReferenceKey(bill.invoiceNumber) === invoice &&
    (!target.supplier || materialKey(target.supplier) === materialKey(bill.supplier)))
  if (rows.length === 1) return rows[0]
}
