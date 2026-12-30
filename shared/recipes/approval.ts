import { z } from 'zod'
import type { Recipe } from '../recipes'

export const saleReviewSchema = z.strictObject({
  version: z.literal(1),
  productId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  recipeRevision: z.int().positive(),
  menuRevision: z.int().nonnegative(),
})
export type SaleReview = z.infer<typeof saleReviewSchema>

const confirmation = saleReviewSchema.extend({
  installationId: z.uuid(),
  operationId: z.uuid(),
  decisionRevision: z.int().nonnegative(),
  confirmed: z.literal(true),
})
export const saleDecisionSchema = z.discriminatedUnion('target', [
  confirmation.extend({ target: z.literal('approved'), packaging: z.enum(['tracked', 'none']) }),
  confirmation.extend({
    target: z.literal('revoked'),
    reason: z.string().trim().min(1).max(200).regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u),
  }),
])

export type SaleDecision = z.infer<typeof saleDecisionSchema>
export type SaleRecord = SaleReview & {
  installationId: string
  operationId: string
  decisionRevision: number
  actor: string
  at: string
  packaging: 'tracked' | 'none'
  target: 'approved' | 'revoked'
  reason?: string
}

export type SaleApproval = SaleReview & {
  installationId: string
  name: string
  recipe: Recipe
  state: 'pending' | 'approved' | 'revoked' | 'stale'
  decisionRevision: number
  history: SaleRecord[]
  issue?: string
}
