import { grouped } from './purchaseIndex'
import { billTotals, type MaterialBill } from '../materialBills'
import { billBalance, type MaterialSettlement } from '../materialSettlement'
import { materialKey } from '../materials'
import { latestSuppliers, remainingOrderLines, type ProcurementRecord } from '../procurement'

export type SupplierBook = {
  bills: readonly MaterialBill[]
  settlements: readonly MaterialSettlement[]
  procurement?: readonly ProcurementRecord[]
}
export type CreditTerms = {
  supplier: string
  leadDays?: number
  creditDays?: number
  creditLimit?: number
  outstanding: number
  committed: number
  availableCredit?: number
}

function balances({ bills, settlements }: SupplierBook) {
  const byBill = grouped(settlements, row => row.billId)
  const due = new Map<string, number>()
  for (const bill of bills) {
    const key = materialKey(bill.supplier)
    // A credit on a different invoice may not be transferable.
    const { due: amount } = billBalance(bill, byBill.get(bill.operationId) ?? [])
    due.set(key, (due.get(key) ?? 0) + amount)
  }
  return due
}

function commitments({ bills, procurement = [] }: SupplierBook) {
  const byOrder = grouped(bills, bill => bill.orderId)
  const closed = new Set(procurement.flatMap(record => record.action === 'close' ? [record.targetId] : []))
  const committed = new Map<string, number>()
  for (const order of procurement) {
    if (order.action !== 'order') continue
    const key = materialKey(order.supplier)
    const purpose = closed.has(order.operationId) ? 'received-unbilled' : 'billing'
    const remaining = remainingOrderLines(order, byOrder.get(order.operationId) ?? [], purpose)
    committed.set(key, (committed.get(key) ?? 0) + billTotals(remaining).total)
  }
  return committed
}

// Estimate room after existing commitments. Do not count it as an approval from the supplier.
export function supplierTerms(book: SupplierBook) {
  const debts = balances(book)
  const orders = commitments(book)
  const terms = new Map<string, CreditTerms>()
  for (const profile of latestSuppliers(book.procurement ?? [])) {
    if (!profile.active) continue
    const { supplier, leadDays, creditDays, creditLimit } = profile
    const key = materialKey(supplier)
    const outstanding = debts.get(key) ?? 0
    const committed = orders.get(key) ?? 0
    const availableCredit = creditLimit === undefined ? undefined : Math.max(0, creditLimit - outstanding - committed)
    terms.set(key, { supplier, leadDays, creditDays, creditLimit, availableCredit, outstanding, committed })
  }
  return terms
}

export function fitsCredit({ creditDays, availableCredit }: CreditTerms, cost: number) {
  return !!creditDays && availableCredit !== undefined && cost > 0 && cost <= availableCredit
}
