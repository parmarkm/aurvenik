import type { InventoryInput, InventoryMovement, InventoryReview, InventoryView, MaterialNeed } from '../../shared/inventory'
import { MaterialError } from '../../shared/materials'
import { identity } from './inventoryBalances'
import { lotAllocator } from './materialLots'

type Report = Extract<InventoryInput, MaterialNeed>
type Decision = InventoryInput & { reportId: string }

function hold(view: InventoryView, input: Report, onHand: number) {
  const quantity = input.action === 'dispose' ? input.quantity : Math.round((onHand - input.quantity) * 1000) / 1000
  if (quantity <= 0) return []
  const picks = lotAllocator(view).hold({ ...input, quantity }, input.receiptId)
  if (input.receiptId && picks[0]?.quantity !== quantity) {
    throw new MaterialError('Check the selected supplier lot and its remaining quantity.', 409)
  }
  return picks
}

function report(view: InventoryView, input: Report, actor: string, at: string): InventoryReview {
  const { operationId, action, quantity, reason } = input
  const key = identity(input)
  const row = view.balances.find(item => identity(item) === key)
  if (!row) throw new MaterialError('Choose an existing material.', 400)
  if (view.reviews.some(review => review.status === 'pending' && identity(review) === key)) {
    throw new MaterialError('A report for this material is awaiting review.', 409)
  }
  if (action === 'dispose' && quantity > row.onHand) {
    throw new MaterialError('The available stock on hand is less than the reported quantity.', 409)
  }
  const heldPicks = hold(view, input, row.onHand)
  return {
    ...(heldPicks.length ? { heldPicks } : {}),
    operationId, kind: row.kind, name: row.name, action, quantity, expected: row.onHand,
    reason, actor, at, status: 'pending',
  }
}

function decision(view: InventoryView, input: Decision, reviewer: string, reviewedAt: string): InventoryReview {
  const prior = view.reviews.find(record => record.operationId === input.reportId)
  if (!prior) throw new MaterialError('Inventory report not found.', 400)
  if (prior.status !== 'pending') throw new MaterialError('This report has already been reviewed.', 409)
  const status = input.action === 'approve' ? 'approved' : 'rejected'
  return { ...prior, status, reviewer, reviewedAt }
}

function adjustment(review: InventoryReview, actor: string, at: string): InventoryMovement[] {
  if (review.status !== 'approved') return []
  const { action, kind, name, quantity, expected, reason } = review
  // Post the original variance. Preserve deliveries and production since the count.
  const change = action === 'count' ? Math.round((quantity - expected) * 1000) / 1000 : -quantity
  const type = action === 'count' ? 'adjustment' : 'disposal'
  const picked = change < 0 && review.heldPicks ? { picks: review.heldPicks } : {}
  return change ? [{ kind, name, type, quantity: change, actor, at, reason, ...picked }] : []
}

export function reviewEffect(view: InventoryView, input: InventoryInput, actor: string, at: string) {
  const review = 'reportId' in input ? decision(view, input, actor, at) : report(view, input, actor, at)
  return { review, movements: adjustment(review, actor, at) }
}
