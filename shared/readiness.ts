import { StockError } from './stock'
import { z } from 'zod'
import { checkoutSchema } from './contracts'

export const readinessSchema = checkoutSchema.extend({ holdRevision: z.int().nonnegative().optional() })
export type ReadinessQuery = z.infer<typeof readinessSchema>
export type SaleIssue = {
  productId?: string
  reason: 'NO_RECIPE' | 'REVIEW_REQUIRED' | 'INVALID_YIELD' | 'MATERIAL_UNMAPPED'
    | 'PACKAGING_UNRESOLVED' | 'SHORTAGE' | 'STALE'
  message: string
}

export type SaleReadiness = {
  version: 1
  status: 'ready' | 'blocked' | 'unavailable'
  reviewRef?: string
  issues: SaleIssue[]
}

export function matchReview(result: SaleReadiness, expected?: string) {
  if (result.status === 'unavailable') throw new StockError('Sale readiness unavailable. Check again.')
  if (result.status !== 'ready') throw new StockError(result.issues.map(i => i.message).join(' '))
  if (result.reviewRef !== expected) throw new StockError('Order or recipe review changed. Check again before taking payment.')
}
