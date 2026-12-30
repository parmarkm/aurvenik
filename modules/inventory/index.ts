export type MaterialKind = 'ingredient' | 'packaging'
type Item = { kind: MaterialKind; name: string }
export type MaterialNeed = Item & { quantity: number }

export type InventoryBalance = Item & {
  key: string
  received: number
  used: number
  adjusted: number
  disposed: number
  returned?: number
  pending: number
  onHand: number
  available: number
  expired?: number
}

export type MaterialPick = { receiptId: string; quantity: number; lot?: string }
export type MaterialLot = {
  receiptId: string; remaining: number; expired: boolean
  code?: string; expiry?: string; receivedAt?: string; lot?: string
}

type Recorded = { actor: string; at: string }
export type InventoryMovement = MaterialNeed & Recorded & {
  type: 'receipt' | 'use' | 'adjustment' | 'disposal' | 'return'
  batch?: number
  issueId?: string
  trialAction?: 'issue' | 'return'
  sale?: { receipt: number; productId: string; name: string; quantity: number; recipeRevision: number
    clearance?: { installationId: string; decisionRevision: number; operationId: string; outletId: string | null } }
  receiptId?: string
  billId?: string
  picks?: MaterialPick[]
  reason?: string
}

export type InventoryReport = MaterialNeed & { action: 'count' | 'dispose'; reason: string }
export type InventoryReview = InventoryReport & Recorded & {
  operationId: string
  expected: number
  heldPicks?: MaterialPick[]
  status: 'pending' | 'approved' | 'rejected'
  reviewer?: string
  reviewedAt?: string
}

export type InventoryView = {
  revision: string
  balances: InventoryBalance[]
  movements: InventoryMovement[]
  reviews: InventoryReview[]
  lots?: MaterialLot[]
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
