import type { OrderItem } from '../../shared/contracts'
import { hasBarcode, requiresStock, type MenuProduct } from '../../shared/products'
import { StockError, type BatchAllocation, type CounterStock } from '../../shared/stock'

export type Availability = { number: number; productId: string; bakery: number; outlet: number; expiry: string; held?: boolean }

// The menu establishes the stock rule even before the first batch. Retain
// tracking for any product with existing lots, including pre-upgrade ones.
export function stockItems(items: OrderItem[], batches: Availability[], products: MenuProduct[]) {
  const menu = new Map(products.map(product => [product.id, product]))
  const planned = new Set(batches.map(batch => batch.productId))
  return items.filter(({ productId }) => {
    const product = menu.get(productId)
    if (!product?.active) throw new StockError('This item is unavailable. Refresh the menu and review the order.')
    if (!hasBarcode(product)) throw new StockError('Ask the admin to set a valid barcode for ' + product.name + ' in Menu items.')
    return requiresStock(product) || planned.has(productId)
  })
}

export function summarizeStock(batches: Availability[], products: MenuProduct[]): CounterStock {
  const summary: CounterStock = Object.create(null)
  const eligible = new Set<string>()
  for (const product of products) {
    if (!product.active) continue
    const coded = hasBarcode(product)
    if (coded) eligible.add(product.id)
    if (!coded || requiresStock(product)) summary[product.id] = { bakery: 0, outlet: 0, batches: [] }
  }
  for (const batch of batches) {
    if (!eligible.has(batch.productId)) {
      // Archived and uncoded items keep their rule, without exposing usable lots.
      summary[batch.productId] = { bakery: 0, outlet: 0, batches: [], ruleLocked: true }
      continue
    }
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

export function allocate(tracked: OrderItem[], batches: Availability[], prior: BatchAllocation[], scan?: number) {
  const product = batches.find(batch => batch.number === scan)?.productId
  if (scan !== undefined && !tracked.some(item => item.productId === product)) {
    throw new StockError('This batch is unavailable for this order.')
  }
  return tracked.flatMap(item => allocateItem(item, batches, prior, scan))
}
