import type { OrderItem } from '../../shared/contracts'
import { StockError, type BatchAllocation, type CounterStock } from '../../shared/stock'

export type Availability = { number: number; productId: string; bakery: number; outlet: number; expiry: string; held?: boolean }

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

// Only newly requested units can be picked from another batch. If the cashier
// reduces a mixed line, keep eligible units from the original reservations.
function retain(item: OrderItem, candidates: Availability[], prior: BatchAllocation[]) {
  const previous = prior.filter(line => line.productId === item.productId)
  const reserved = previous.reduce((total, line) => total + line.quantity, 0)
  const keep = Math.min(item.quantity, reserved)
  let needed = keep
  const result: BatchAllocation[] = []
  for (const line of previous) {
    const batch = candidates.find(candidate => candidate.number === line.batch)
    const quantity = Math.min(needed, line.quantity, batch?.outlet ?? 0)
    if (quantity > 0) result.push({ ...line, quantity })
    needed -= quantity
  }
  if (needed && previous.some(line => candidates.find(batch => batch.number === line.batch)?.held)) {
    throw new StockError('A stock shortage affects this reservation. Ask the owner to review it in Night close.')
  }
  if (needed) throw new StockError('Reserved stock expired or is unavailable. Remove the affected item and scan it again.')
  return { result, newUnits: item.quantity - keep }
}

function allocateItem(
  item: OrderItem, batches: Availability[], prior: BatchAllocation[], scanned?: number,
) {
  const candidates = batches.filter(batch => batch.productId === item.productId)
  const { result, newUnits } = retain(item, candidates, prior)
  let remaining = newUnits
  function use(batch: Availability, requested: number) {
    const allocated = result.find(line => line.batch === batch.number)
    const quantity = Math.min(requested, remaining, batch.outlet - (allocated?.quantity ?? 0))
    if (quantity <= 0) return false
    if (allocated) allocated.quantity += quantity
    else result.push({ batch: batch.number, productId: item.productId, quantity })
    remaining -= quantity
    return true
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
  for (const line of prior) tracked.add(line.productId)
  return items.filter(item => tracked.has(item.productId)).flatMap(item => allocateItem(item, batches, prior, scan))
}
