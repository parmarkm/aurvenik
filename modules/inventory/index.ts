export type MaterialKind = 'ingredient' | 'packaging'
type Item = { kind: MaterialKind; name: string }
export type MaterialNeed = Item & { quantity: number }

export type InventoryBalance = Item & {
  key: string
  received: number
  used: number
  adjusted: number
  disposed: number
  pending: number
  onHand: number
  available: number
}

type Recorded = { actor: string; at: string }
export type InventoryMovement = MaterialNeed & Recorded & {
  type: 'receipt' | 'use' | 'adjustment' | 'disposal'
  batch?: number
  reason?: string
}

export type InventoryReport = MaterialNeed & { action: 'count' | 'dispose'; reason: string }
export type InventoryReview = InventoryReport & Recorded & {
  operationId: string
  expected: number
  status: 'pending' | 'approved' | 'rejected'
  reviewer?: string
  reviewedAt?: string
}

export type InventoryView = {
  revision: string
  balances: InventoryBalance[]
  movements: InventoryMovement[]
  reviews: InventoryReview[]
}

export type InventoryPrompt = { action: 'show' } | InventoryReport | (Item & { action: 'approve' | 'reject' })

export type MaterialRecipe = {
  ingredients: { name: string; grams: number }[]
  yieldUnits?: number
  packaging?: { name: string; units: number }[]
}

export function packagingNeeds(recipe: MaterialRecipe, quantity: number): MaterialNeed[] {
  return (recipe.packaging ?? []).map(({ name, units }) => ({ name, kind: 'packaging', quantity: units * quantity }))
}
