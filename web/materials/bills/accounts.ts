import type { MaterialBill } from '../../../shared/materialBills'
import { billBalance, type MaterialSettlement } from '../../../shared/materialSettlement'
import { materialKey } from '../../../shared/materials'

export type BillAccount = {
  bill: MaterialBill; entries: MaterialSettlement[]; balance: ReturnType<typeof billBalance>
}

export function accountFor(bill: MaterialBill, entries: MaterialSettlement[]): BillAccount {
  return { bill, entries, balance: billBalance(bill, entries) }
}

export function accountsFor(bills: MaterialBill[], entries: MaterialSettlement[]) {
  const byBill = new Map<string, MaterialSettlement[]>()
  for (const entry of entries) {
    const rows = byBill.get(entry.billId) ?? []
    rows.push(entry)
    byBill.set(entry.billId, rows)
  }
  return bills.map(bill => accountFor(bill, byBill.get(bill.operationId) ?? []))
}

export function accountTotals(accounts: BillAccount[]) {
  return accounts.reduce(({ total, due, credit }, { bill, balance }) => ({
    total: total + bill.total, due: due + balance.due, credit: credit + balance.credit,
  }), { total: 0, due: 0, credit: 0 })
}

// A credit on one invoice stays visible even when another invoice has money due.
export function supplierBalances(accounts: BillAccount[]) {
  const groups = new Map<string, BillAccount[]>()
  for (const account of accounts) {
    const key = materialKey(account.bill.supplier)
    const rows = groups.get(key) ?? []
    rows.push(account)
    groups.set(key, rows)
  }
  return [...groups.values()].map(rows => ({
    supplier: rows[0].bill.supplier, count: rows.length, ...accountTotals(rows),
  })).sort((a, b) => b.due - a.due || a.supplier.localeCompare(b.supplier))
}
