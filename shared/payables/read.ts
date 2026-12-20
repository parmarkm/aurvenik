import { billBalance } from '../materialSettlement'
import { materialKey } from '../materials'
import { latestSuppliers } from '../procurement'
import { fromLegacy } from '../supply'
import type { MaterialBill } from '../materialBills'
import type { AdvanceRow, DeliveryRow, PayableBook, PayableRow, TaxPosition } from './types'

export function accountMapping({ entries }: PayableBook) {
  for (const { change } of entries) if (change.action === 'setup') return change.mapping
}

export function posted({ entries }: PayableBook, id: string) {
  return entries.find(row => row.change.action === 'postBill' && row.change.billId === id)
}

export function lineTaxes({ entries }: PayableBook, billId: string) {
  const rows = new Map<string, TaxPosition>()
  for (const { effect } of entries) {
    for (const tax of effect.taxes ?? []) if (tax.billId === billId) rows.set(tax.receiptId, tax)
  }
  return [...rows.values()]
}

export function terms(book: PayableBook, bill: MaterialBill) {
  const supplier = latestSuppliers(book.suppliers).find(row => materialKey(row.supplier) === materialKey(bill.supplier))
  if (supplier?.creditDays == null) return
  const due = new Date(bill.invoiceDate + 'T00:00:00Z')
  due.setUTCDate(due.getUTCDate() + supplier.creditDays)
  return due.toISOString().slice(0, 10)
}

export function payableRows(book: PayableBook): PayableRow[] {
  return book.bills.map(bill => {
    const posting = posted(book, bill.operationId)
    const amounts = billBalance(bill, book.settlements)
    const dueDate = posting?.change.action === 'postBill' ? posting.change.due : terms(book, bill)
    const taxes = lineTaxes(book, bill.operationId)
    const separate = taxes.reduce((n, { credit }) => n + credit.tax - credit.blocked, 0)
    return {
      bill, ...amounts, taxes, posted: !!posting, dueDate,
      overdue: !!dueDate && dueDate < book.today && amounts.due > 0,
      cost: posting ? bill.total - amounts.credited - separate : bill.subtotal,
    }
  })
}

export function advances({ entries }: PayableBook): AdvanceRow[] {
  const rows = new Map<string, AdvanceRow>()
  for (const { operationId, change } of entries) {
    if (change.action === 'advance') {
      const { supplier, date, reference, amount } = change
      rows.set(operationId, { advanceId: operationId, supplier, date, reference, amount, remaining: amount })
    } else if (change.action === 'applyAdvance') {
      const row = rows.get(change.advanceId)
      if (row) row.remaining -= change.amount
    }
  }
  return [...rows.values()]
}

function invoiced(book: PayableBook, receiptId: string) {
  let postedQuantity = 0, billed = 0
  for (const bill of book.bills) {
    const line = bill.lines.find(l => l.receiptId === receiptId)
    if (!line || !bill.matched) continue
    const quantity = fromLegacy(line.quantity, line.kind)
    billed += quantity
    if (posted(book, bill.operationId)) postedQuantity += quantity
  }
  return { billed, postedQuantity }
}

export function accrual(book: PayableBook, receiptId: string) {
  const rows = book.entries.map(row => row.effect)
  const original = rows.find(row => row.accrued?.receiptId === receiptId)?.accrued
  const cleared = rows.flatMap(row => row.cleared ?? []).filter(row => row.receiptId === receiptId)
  const amount = cleared.reduce((n, row) => n + row.amount, 0)
  const quantity = cleared.reduce((n, row) => n + row.quantity, 0)
  return { original, amount, quantity }
}

export function deliveries(book: PayableBook): DeliveryRow[] {
  return book.supply.flatMap(({ operationId: receiptId, kind, change, siteId }) => {
    if (!kind || change.action !== 'delivery' || !change.accepted) return []
    const { accepted, supplier, code, lot, reference, date } = change
    const { billed, postedQuantity } = invoiced(book, receiptId)
    const { original, amount } = accrual(book, receiptId)
    return [{
      receiptId, siteId, supplier, reference, code, lot, date, kind, accepted,
      unbilled: accepted - billed, unposted: accepted - postedQuantity,
      accrued: !!original, outstanding: (original?.amount ?? 0) - amount,
    }]
  })
}
