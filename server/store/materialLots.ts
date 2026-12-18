import type {
  InventoryBalance, InventoryView, MaterialLot, MaterialNeed, MaterialPick,
} from '../../shared/inventory'
import type { BillLine, MaterialBill } from '../../shared/materialBills'
import { identity } from './inventoryBalances'
import { tradingWindow } from './tradingDay'

// Negative stock can predate a delivery after a shortage override. Settle that gap once,
// in bill order, without identifying any earlier batch as consuming this lot.
export function offsetDeficits(lines: BillLine[], balances: InventoryBalance[]) {
  const debts = new Map(balances.filter(row => row.onHand < 0).map(row => [identity(row), -row.onHand]))
  return lines.map(line => {
    const key = identity(line)
    const debt = debts.get(key) ?? 0
    const priorDeficit = Math.min(line.quantity, debt)
    debts.set(key, debt - priorDeficit)
    return priorDeficit ? { ...line, priorDeficit } : line
  })
}

function pickTotals(picks: MaterialPick[]) {
  const sums = new Map<string, number>()
  for (const { receiptId, quantity } of picks) sums.set(receiptId, (sums.get(receiptId) ?? 0) + quantity)
  return sums
}

function heldPicks(view: Pick<InventoryView, 'reviews'>) {
  return pickTotals(view.reviews.flatMap(row => row.status === 'pending' ? row.heldPicks ?? [] : []))
}

function earliestFirst(bills: MaterialBill[]) {
  const rows = bills.flatMap(({ receivedAt, lines }) => lines.map(line => ({ line, receivedAt })))
  return rows.sort((a, b) =>
    (a.line.expiry ?? 'z').localeCompare(b.line.expiry ?? 'z') || a.receivedAt.localeCompare(b.receivedAt))
}

// Reads subtract only stored picks. A new receipt or a changed expiry status can never
// reassign a historical movement to a different lot.
export function inventoryLots(view: Omit<InventoryView, 'revision'>, bills: MaterialBill[], now: Date) {
  const day = tradingWindow(now, '00:00').day
  const issued = pickTotals(view.movements.flatMap(row => row.picks ?? []))
  const held = heldPicks(view)
  const balances = new Map(view.balances.map(row => [identity(row), { ...row }]))
  const lots = earliestFirst(bills).map(({ line }) => {
    const { receiptId, expiry, quantity, priorDeficit = 0 } = line
    const remaining = quantity - priorDeficit - (issued.get(receiptId) ?? 0)
    const expired = !!expiry && expiry < day
    const balance = balances.get(identity(line))
    if (balance && expired && remaining > 0) {
      balance.expired = (balance.expired ?? 0) + remaining
      // A pending disposal or missing quantity may already hold some of this lot.
      balance.available -= remaining - (held.get(receiptId) ?? 0)
    }
    return { receiptId, remaining, expired }
  })
  return { balances: [...balances.values()], lots }
}

type Slot = MaterialLot & { key: string }

function availableLots(view: InventoryView) {
  const receipts = new Map(view.movements.flatMap(row => row.receiptId ? [[row.receiptId, identity(row)] as const] : []))
  const held = heldPicks(view)
  return (view.lots ?? []).flatMap(lot => {
    const key = receipts.get(lot.receiptId)
    const remaining = lot.remaining - (held.get(lot.receiptId) ?? 0)
    return key && remaining > 0 ? [{ ...lot, remaining, key }] : []
  })
}

function pick(slots: Slot[], need: MaterialNeed, includeExpired: boolean) {
  const result: MaterialPick[] = []
  const key = identity(need)
  let left = need.quantity
  for (const slot of slots) {
    if (left <= 0) break
    if (slot.key !== key || slot.remaining <= 0 || (!includeExpired && slot.expired)) continue
    const quantity = Math.min(left, slot.remaining)
    slot.remaining -= quantity
    left -= quantity
    result.push({ receiptId: slot.receiptId, quantity })
  }
  return result
}

// One allocator per command. Quick deliveries and approved positive count differences
// remain unassigned, so picks only ever represent the billed portion.
export function lotAllocator(view: InventoryView) {
  const slots = availableLots(view)
  return {
    production: (need: MaterialNeed) => pick(slots, need, false),
    hold: (need: MaterialNeed, receiptId?: string) => {
      const eligible = receiptId ? slots.filter(slot => slot.receiptId === receiptId) : slots
      return pick(eligible, need, true)
    },
  }
}
