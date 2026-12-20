import type { InventoryBalance, InventoryMovement, InventoryReview, MaterialNeed } from '../../shared/inventory'
import { materialKey, type MaterialReceipt } from '../../shared/materials'

type Material = Pick<MaterialNeed, 'kind' | 'name'>

export function identity({ kind, name }: Material) {
  return kind + ':' + materialKey(name)
}

export function delivery(receipt: MaterialReceipt): InventoryMovement {
  const { kind, name, quantity, receivedAt, receivedBy, operationId, billId } = receipt
  const source = billId ? { billId, receiptId: operationId } : {}
  return { kind, name, quantity, type: 'receipt', actor: receivedBy, at: receivedAt, ...source }
}

function opening({ kind, name }: Material): InventoryBalance {
  return {
    kind, name, key: materialKey(name), received: 0, used: 0, adjusted: 0, disposed: 0,
    pending: 0, onHand: 0, available: 0,
  }
}

function exact(value: number) {
  return Math.round(value * 1000) / 1000
}

function apply(row: InventoryBalance, { type, quantity }: InventoryMovement) {
  if (type === 'receipt') row.received = exact(row.received + quantity)
  if (type === 'use') row.used = exact(row.used - quantity)
  if (type === 'disposal') row.disposed = exact(row.disposed - quantity)
  if (type === 'return') row.returned = exact((row.returned ?? 0) - quantity)
  if (type === 'adjustment') row.adjusted = exact(row.adjusted + quantity)
  row.onHand = exact(row.onHand + quantity)
  row.available = exact(row.available + quantity)
}

function hold(row: InventoryBalance, review: InventoryReview) {
  // A reported loss is unavailable even while an admin investigates the discrepancy.
  const missing = Math.max(0, exact(review.expected - review.quantity))
  const quantity = review.action === 'dispose' ? review.quantity : missing
  row.pending = exact(row.pending + quantity)
  row.available = exact(row.available - quantity)
}

export function balances(movements: InventoryMovement[], reviews: InventoryReview[]) {
  const rows = new Map<string, InventoryBalance>()
  for (const movement of movements) {
    const key = identity(movement)
    const row = rows.get(key) ?? opening(movement)
    apply(row, movement)
    rows.set(key, row)
  }
  for (const review of reviews) {
    const row = rows.get(identity(review))
    if (row && review.status === 'pending') hold(row, review)
  }
  return [...rows.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
}
