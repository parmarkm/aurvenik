import type { InventoryView } from '../inventory'
import type { MaterialBill } from '../materialBills'

type Dated = { code: string; expiry: string; receivedAt: string }

// Physical receipt dates define shelf life even before a supplier invoice arrives.
// A single delivery can be priced by several later invoices.
export function lotDates(view: InventoryView, bills: readonly MaterialBill[]) {
  const arrivals = new Map<string, Dated>()
  for (const { code, expiry, receiptId, receivedAt } of view.lots ?? []) {
    if (code && expiry && receivedAt) arrivals.set(receiptId, { code, expiry, receivedAt })
  }
  for (const bill of bills) {
    if (bill.matched) continue
    for (const { code, expiry, receiptId } of bill.lines) {
      if (expiry && !arrivals.has(receiptId)) arrivals.set(receiptId, { code, expiry, receivedAt: bill.receivedAt })
    }
  }
  return arrivals
}
