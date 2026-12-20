import { billReferenceKey, type BillInput } from '../../../shared/materialBills'
import { MaterialError, materialKey } from '../../../shared/materials'
import type { ProcurementRecord } from '../../../shared/procurement'
import { toLegacy, type SupplyEntry } from '../../../shared/supply'
import { billedQuantities } from '../supplyRows'

// Only aggregate quantities cross into the order book. A delivery consumes
// purchase authority once, even when several later bills refer to it.
function deliveriesByOrder(entries: SupplyEntry[]) {
  type Totals = Map<string, { received: number; billed: number }>
  const orders = new Map<string, Totals>()
  const matched = billedQuantities(entries)
  for (const { change, kind, operationId } of entries) {
    if (change.action !== 'delivery' || !change.orderId || !change.accepted) continue
    if (!kind) throw new MaterialError('Check the unit on the saved site delivery.', 409)
    const lines: Totals = orders.get(change.orderId) ?? new Map()
    const totals = lines.get(change.code) ?? { received: 0, billed: 0 }
    totals.received += Math.round(toLegacy(change.accepted, kind) * 1000)
    totals.billed += Math.round(toLegacy(matched.get(operationId) ?? 0, kind) * 1000)
    lines.set(change.code, totals)
    orders.set(change.orderId, lines)
  }
  return orders
}

export function withDeliveries(records: ProcurementRecord[], entries: SupplyEntry[]): ProcurementRecord[] {
  const orders = deliveriesByOrder(entries)
  return records.map(row => {
    const lines = orders.get(row.operationId)
    if (!lines || row.action !== 'order') return row
    const siteReceived = Array.from(lines, ([code, total]) => ({
      code, quantity: total.received / 1000, billed: total.billed / 1000,
    }))
    return { ...row, siteReceived }
  })
}

// Direct bills add stock. An invoice for a delivery already on hand must
// use the matching operation, even if the operator leaves the PO blank.
export function checkDirectDelivery(entries: SupplyEntry[], input: BillInput) {
  const supplier = materialKey(input.supplier)
  const reference = billReferenceKey(input.invoiceNumber)
  const matched = billedQuantities(entries)
  for (const { operationId, change } of entries) {
    if (operationId === input.operationId) throw new MaterialError('This operation ID is already in use.', 409)
    if (change.action !== 'delivery' || supplier !== materialKey(change.supplier)) continue
    if (!change.accepted) continue
    const lot = billReferenceKey(change.lot)
    const same = input.lines.some(line => line.code === change.code && (!line.lot || lot === billReferenceKey(line.lot)))
    if (!same) continue
    if (change.accepted > (matched.get(operationId) ?? 0)) {
      throw new MaterialError(change.code + ' has an unbilled delivery. Match its invoice or enter a different new lot.', 409)
    }
    if (reference === billReferenceKey(change.reference)) {
      throw new MaterialError(change.code + ' was already received under this reference and lot.', 409)
    }
  }
}
