import type { BillLine } from '../materialBills'
import { fromLegacy } from '../supply'
import { accrual, deliveries } from './read'
import { requireFact, type Change } from './schema'
import type { PayableBook, Proposal } from './types'

export function share(amount: number, units: number, total: number) {
  requireFact(total > 0 && units >= 0 && units <= total, 'Check the original quantity and previous allocations.')
  const divisor = BigInt(total)
  return Number((BigInt(amount) * BigInt(units) + divisor / 2n) / divisor)
}

export function accrue(book: PayableBook, change: Change<'accrue'>): Proposal {
  const { receiptId, amount, date } = change
  const row = deliveries(book).find(item => item.receiptId === receiptId)
  requireFact(row?.unposted && !row.accrued, 'Select an accepted delivery with unposted units and no previous accrual.')
  requireFact(date >= row.date, 'Accrual cannot precede delivery.')
  return {
    summary: 'Recognize provisional inventory and the matching unbilled liability.',
    supplier: row.supplier, accrued: { receiptId, quantity: row.unposted, amount },
    movements: [{ inventory: amount, unbilled: -amount }], sourceIds: [receiptId],
  }
}

export function allocation(book: PayableBook, line: BillLine, date: string) {
  const { receiptId } = line
  const { original, amount, quantity } = accrual(book, receiptId)
  if (!original) return []
  const prior = book.entries.find(row => row.effect.accrued?.receiptId === receiptId)
  requireFact(prior && date >= prior.change.date, 'Post this invoice on or after the delivery accrual.')
  const applied = fromLegacy(line.quantity, line.kind)
  const cumulative = share(original.amount, quantity + applied, original.quantity)
  return [{ receiptId, quantity: applied, amount: cumulative - amount }]
}
