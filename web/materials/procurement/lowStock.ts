import { procurementStatus, remainingOrderLines } from '../../../shared/procurement'
import { stockRows } from '../stockBook'
import type { Data } from './model'

function pendingQuantities({ records, book }: Data) {
  const totals = new Map<string, number>()
  for (const doc of records) {
    if (doc.action !== 'indent' && doc.action !== 'order') continue
    const status = procurementStatus(doc, records, book.bills)
    if (status !== 'open' && status !== 'partial') continue
    const lines = doc.action === 'order' ? remainingOrderLines(doc, book.bills) : doc.lines
    for (const { code, quantity } of lines) totals.set(code, (totals.get(code) ?? 0) + quantity)
  }
  return totals
}

// A reorder threshold tells us when to buy, not how much to stock. Only suggest measurable shortfalls.
export function shortfalls(data: Data) {
  const incoming = pendingQuantities(data)
  return stockRows(data.book).flatMap(({ item, balance, low }) => {
    if (!low) return []
    const pending = incoming.get(item.code) ?? 0
    const target = item.reorderLevel ?? 0
    const gap = target - (balance?.available ?? 0) - pending
    if (gap <= 0 && pending) return []
    return [{ code: item.code, quantity: Math.max(0, gap) }]
  })
}
