import { billReferenceKey, type MaterialBill } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import type { Target } from './billDraft'
import type { BillAccount } from './accounts'

function matches(bill: MaterialBill, search: string) {
  const query = materialKey(search)
  if (billReferenceKey(bill.invoiceNumber).includes(billReferenceKey(search))) return true
  if ([bill.supplier, bill.invoiceDate, bill.receivedBy].some(value => materialKey(value).includes(query))) return true
  return bill.lines.some(line => [line.name, line.code, line.lot ?? ''].some(value => materialKey(value).includes(query)))
}

export function searchBills(bills: MaterialBill[], search: string) {
  return bills.filter(bill => matches(bill, search))
}

export function searchAccounts(accounts: BillAccount[], search: string, supplier: string, openOnly: boolean) {
  const reference = billReferenceKey(search)
  return accounts.filter(({ bill, entries, balance }) => {
    if (openOnly && !balance.due) return false
    if (supplier && materialKey(supplier) !== materialKey(bill.supplier)) return false
    return matches(bill, search) || entries.some(entry => billReferenceKey(entry.reference).includes(reference))
  })
}

export function needsBill(target?: Target) {
  return target && ['print', 'return', 'credit', 'payment'].includes(target.action)
}

// A prompt must identify one saved invoice before opening its preview or a financial form.
export function selectBill(bills: MaterialBill[], target?: Target) {
  if (!target || !needsBill(target)) return
  const invoice = billReferenceKey(target.invoiceNumber ?? target.search ?? '')
  if (!invoice) return
  const rows = bills.filter(bill =>
    billReferenceKey(bill.invoiceNumber) === invoice &&
    (!target.supplier || materialKey(target.supplier) === materialKey(bill.supplier)))
  if (rows.length === 1) return rows[0]
}
