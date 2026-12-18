import { grouped, references } from './purchaseIndex'
import type { MaterialBill } from '../materialBills'
import { procurementStatus, remainingOrderLines, type ProcurementRecord } from '../procurement'

export type Pipeline = {
  indented: number; ordered: number; undated: number; overdue: number
  arrivals: { quantity: number; day: string }[]
}

export function emptyPipeline(): Pipeline {
  return { indented: 0, ordered: 0, undated: 0, overdue: 0, arrivals: [] }
}

export function pendingByCode(records: ProcurementRecord[], bills: MaterialBill[], today: string) {
  const index = new Map<string, Pipeline>()
  const related = references(records)
  const receipts = grouped(bills, bill => bill.orderId)
  for (const doc of records) {
    if (doc.action !== 'indent' && doc.action !== 'order') continue
    const linked = receipts.get(doc.operationId) ?? []
    const status = procurementStatus(doc, related(doc.operationId), linked)
    if (status !== 'open' && status !== 'partial') continue
    const lines = doc.action === 'order' ? remainingOrderLines(doc, linked) : doc.lines
    for (const { code, quantity } of lines) {
      const row = index.get(code) ?? emptyPipeline()
      if (doc.action === 'indent') row.indented += quantity
      else {
        row.ordered += quantity
        if (!doc.neededBy) row.undated += quantity
        else if (doc.neededBy < today) row.overdue += quantity
        else row.arrivals.push({ day: doc.neededBy, quantity })
      }
      index.set(code, row)
    }
  }
  return index
}
