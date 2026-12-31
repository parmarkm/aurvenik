import { z } from 'zod'
import { checkoutSchema, reviewReference, type SaleLine } from './contracts'
import type { TaxComponents, Treatment } from './tax'

// A pricing query carries neither tender nor checkout authority.
export const totalQuery = checkoutSchema.omit({ claimId: true }).extend({
  menuRevision: checkoutSchema.shape.menuRevision.unwrap(),
  holdRevision: z.int().nonnegative().optional(),
  discountRef: z.uuid().optional(),
  previousReview: reviewReference,
}).refine(value => value.holdRevision === undefined || !value.cartCommand)

export type TotalQuery = z.infer<typeof totalQuery>
type LineTax = { base: number; treatment: Treatment; gstBps: number; cessBps: number; tax: TaxComponents }
type Line = SaleLine & { original: number; saving: number; eligible: boolean; gst?: LineTax }

export type CounterTotal = {
  version: 1
  reviewRef: string
  lines: Line[]
  original: number
  saving: number
  rateBps?: number
  payable: number
  // Missing coverage is distinct from an approved nil-rated or exempt sale.
  gst?: { base: number; eligibleNet: number; tax: TaxComponents; rounding: number }
}
