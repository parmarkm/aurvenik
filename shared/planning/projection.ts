import { expiryDate } from '../batches'
import type { InventoryView } from '../inventory'
import type { MaterialBill } from '../materialBills'

type Lot = { expiry: string; quantity: number }
type Arrival = { day: string; quantity: number }
type ProjectionInput = {
  today: string
  available: number
  lots: readonly Lot[]
  arrivals: readonly Arrival[]
  daily: readonly number[]
  shelfLifeDays?: number
}
type ProjectedDay = { day: string; demand: number; unmet: number; closing: number; expired: number }
export type StockProjection = {
  firstShortage?: string
  firstEmpty?: string
  days: ProjectedDay[]
  losses: Lot[]
}

function unheld(view: InventoryView) {
  const amounts = new Map(view.lots?.filter(lot => !lot.expired).map(lot => [lot.receiptId, lot.remaining]))
  for (const review of view.reviews) {
    if (review.status !== 'pending') continue
    for (const { receiptId, quantity } of review.heldPicks ?? []) {
      amounts.set(receiptId, (amounts.get(receiptId) ?? 0) - quantity)
    }
  }
  return amounts
}

// Posted picks and prior deficits are already reflected in each lot's remaining balance.
export function usableLots(view: InventoryView, bills: readonly MaterialBill[]) {
  const remaining = unheld(view)
  const byCode = new Map<string, Lot[]>()
  for (const bill of bills) {
    for (const { code, expiry, receiptId } of bill.lines) {
      const quantity = remaining.get(receiptId) ?? 0
      if (!expiry || quantity <= 0) continue
      const lots = byCode.get(code) ?? []
      lots.push({ expiry, quantity })
      byCode.set(code, lots)
    }
  }
  return byCode
}

// Index i holds everything expiring after demand on day i. The final slot also
// covers undated stock and stock known to last beyond the projection window.
function opening(input: ProjectionInput, index: Map<string, number>) {
  const stock = Array<number>(index.size + 1).fill(0)
  for (const lot of input.lots) {
    const slot = index.get(lot.expiry)
    if (slot !== undefined) stock[slot] += lot.quantity
  }
  let left = Math.max(0, input.available)
  for (let i = 0; i < index.size; i++) {
    stock[i] = Math.min(left, stock[i])
    left -= stock[i]
  }
  stock[index.size] = left
  return stock
}

function expected(arrivals: readonly Arrival[]) {
  const inbound = new Map<string, number>()
  for (const { day, quantity } of arrivals) inbound.set(day, (inbound.get(day) ?? 0) + quantity)
  return inbound
}

// A tiny floating-point remainder from a fractional daily rate is not a lost unit.
function clean(quantity: number) {
  return quantity < 1e-6 ? 0 : quantity
}

function allocator(stock: number[]) {
  let first = 0
  return (i: number, expiry: number, received: number, need: number) => {
    if (received > 0) {
      stock[expiry] += received
      first = Math.min(first, expiry)
    }
    first = Math.max(first, i)
    while (need > 0 && first < stock.length) {
      const used = Math.min(stock[first], need)
      stock[first] = clean(stock[first] - used)
      need = clean(need - used)
      if (!stock[first]) first++
    }
    return clean(need)
  }
}

export function projectStock(input: ProjectionInput): StockProjection {
  const dates = input.daily.map((_, i) => expiryDate(input.today, i))
  const stock = opening(input, new Map(dates.map((day, i) => [day, i])))
  const inbound = expected(input.arrivals)
  const consume = allocator(stock)
  const result: StockProjection = { days: [], losses: [] }
  let closing = Math.max(0, input.available)
  dates.forEach((day, i) => {
    const demand = input.daily[i]
    // Resolve an opening deficit only once, even on a quiet day.
    const need = demand + (i === 0 ? Math.max(0, -input.available) : 0)
    const received = inbound.get(day) ?? 0
    const expiry = input.shelfLifeDays ? Math.min(dates.length, i + input.shelfLifeDays - 1) : dates.length
    const unmet = consume(i, expiry, received, need)
    const expired = stock[i]
    if (expired > 0) result.losses.push({ expiry: day, quantity: expired })
    closing = clean(closing + received - (need - unmet) - expired)
    if (unmet > 0) result.firstShortage ??= day
    if (!closing) result.firstEmpty ??= day
    result.days.push({ day, demand, unmet, closing, expired })
  })
  return result
}
