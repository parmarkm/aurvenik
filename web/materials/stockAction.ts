import type { InventoryBalance, InventoryPrompt, InventoryReview, InventoryView } from '../../shared/inventory'
import { materialKey } from '../../shared/materials'

type Material = Pick<InventoryBalance, 'kind' | 'name'>
type Intent = Exclude<InventoryPrompt, { action: 'show' }> | (Material & { action: 'count' | 'dispose' })
export type OpenDraft = (intent: Intent) => void
export type ReportDraft = { action: 'count' | 'dispose'; balance: InventoryBalance; quantity: string; reason: string }
export type DecisionDraft = { action: 'approve' | 'reject'; report: InventoryReview }
export type Draft = ReportDraft | DecisionDraft

export function materialQuantity(quantity: number, kind: Material['kind']) {
  return quantity.toLocaleString('en-IN') + (kind === 'ingredient' ? ' g' : Math.abs(quantity) === 1 ? ' unit' : ' units')
}

export function signed(quantity: number, kind: Material['kind']) {
  return (quantity > 0 ? '+' : '') + materialQuantity(quantity, kind)
}

export function sameMaterial(a: Material, b: Material) {
  return a.kind === b.kind && materialKey(a.name) === materialKey(b.name)
}

export function resolveDraft(view: InventoryView, reviewStock: boolean, intent: Intent): Draft | string {
  const { action } = intent
  const report = view.reviews.find(row => row.status === 'pending' && sameMaterial(row, intent))
  if (action === 'approve' || action === 'reject') {
    if (!reviewStock) return 'Only the owner or executive chef can approve or reject reports.'
    if (!report) return 'No pending report matches that material. Refresh and check the name and type.'
    return { action, report }
  }
  if (report) return 'A report for that material is already awaiting review.'
  const balance = view.balances.find(row => sameMaterial(row, intent))
  if (!balance) return 'No stock record matches that material. Check the name and type or record a delivery.'
  if (action === 'dispose' && balance.onHand <= 0) return 'There is no available stock to dispose of.'
  const quantity = 'quantity' in intent ? String(intent.quantity) : ''
  const reason = 'reason' in intent ? intent.reason : ''
  return { action, balance, quantity, reason }
}
