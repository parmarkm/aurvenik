import { z } from 'zod'
import { reviewReference, checkoutSchema } from './contracts'

export class HoldError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) {
    super(message)
  }
}

export const holdLabelSchema = z.string()
  .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u, 'Use a single line of text.')
  .trim().normalize().overwrite(value => value.replace(/\s+/g, ' ')).min(1).max(40)
  .regex(/[\p{L}\p{N}\p{S}\p{P}]/u, 'Enter an order name.')

export function holdKey(label: string) {
  return label.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()
}

export const claimSeconds = 120
export const holdClaimSchema = z.strictObject({
  operationId: z.uuid(), claimId: z.uuid(), reviewRef: reviewReference,
  reviewed: checkoutSchema.pick({ items: true, service: true, menuRevision: true }).optional(),
})
export type HoldClaim = z.infer<typeof holdClaimSchema>

export const holdInputSchema = checkoutSchema.omit({ claimId: true }).extend({
  label: holdLabelSchema,
  menuRevision: checkoutSchema.shape.menuRevision.unwrap(),
})

export type HoldInput = z.infer<typeof holdInputSchema>
export type Held = HoldInput & { createdAt: string; revision?: number }

export const amendHoldSchema = z.strictObject({
  operationId: z.uuid(),
  orderId: z.uuid(),
  expectedRevision: z.int().min(0),
  productId: z.string().min(1).max(64),
  quantity: z.int().min(1).max(99),
})
export type AmendHold = z.infer<typeof amendHoldSchema>

export const cancelHoldSchema = amendHoldSchema.pick({ operationId: true, orderId: true, expectedRevision: true })
  .refine(({ operationId, orderId }) => operationId.toLowerCase() !== orderId.toLowerCase())
export type CancelHold = z.infer<typeof cancelHoldSchema>

export const cancellationKeySchema = z.union([
  z.uuid(),
  z.string().regex(/^\d{1,10}$/).refine(key => Number(key) > 0 && Number(key) <= 2147483647),
])
