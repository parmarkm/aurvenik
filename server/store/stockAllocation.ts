import type { OrderItem } from '../../shared/contracts'
import { StockError, type BatchAllocation, type CounterStock } from '../../shared/stock'

export type Availability = { number: number; productId: string; bakery: number; outlet: number; expiry: string }

export function summarizeStock(batches: Availability[]): CounterStock {
  const summary: CounterStock = Object.create(null)
  for (const batch of batches) {
    const item = summary[batch.productId] ??= { bakery: 0, outlet: 0, batches: [] }
    item.bakery += batch.bakery
    item.outlet += batch.outlet
    item.batches.push({ number: batch.number, outlet: batch.outlet, bakery: batch.bakery })
  }
  return summary
}

function allocateItem(
  item: OrderItem, batches: Availability[], prior: BatchAllocation[], scanned?: number,
) {
  const result: BatchAllocation[] = []
  let remaining = item.quantity
  const candidates = batches.filter(batch => batch.productId === item.productId)
  function use(batch: Availability, requested: number) {
    const allocated = result.find(line => line.batch === batch.number)
    const quantity = Math.min(requested, remaining, batch.outlet - (allocated?.quantity ?? 0))
    if (quantity <= 0) return false
    if (allocated) allocated.quantity += quantity
    else result.push({ batch: batch.number, productId: item.productId, quantity })
    remaining -= quantity
    return true
  }

  for (const line of prior) {
    const batch = candidates.find(candidate => candidate.number === line.batch)
    if (batch) use(batch, line.quantity)
  }
  const scannedBatch = candidates.find(batch => batch.number === scanned)
  if (scannedBatch && (!use(scannedBatch, 1) || remaining)) {
    throw new StockError('This batch has no available outlet units for this scan.')
  }
  for (const candidate of candidates) use(candidate, remaining)
  if (remaining) throw new StockError('There are fewer unreserved units at the outlet. Check the available quantity.')
  return result
}

export function allocate(items: OrderItem[], batches: Availability[], prior: BatchAllocation[], scan?: number) {
  const product = batches.find(batch => batch.number === scan)?.productId
  if (scan !== undefined && !items.some(item => item.productId === product)) {
    throw new StockError('This batch is unavailable for this order.')
  }
  const tracked = new Set(batches.map(batch => batch.productId))
  return items.filter(item => tracked.has(item.productId)).flatMap(item => allocateItem(item, batches, prior, scan))
}
