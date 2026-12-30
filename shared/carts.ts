import { z } from 'zod'
import { reviewReference, checkoutSchema, type Checkout, type OrderItem } from './contracts'
import type { BatchAllocation } from './stock'

export type RecoverableCart = {
  orderId: string
  command: string
  items: OrderItem[]
  service: Checkout['service']
  allocation: BatchAllocation[]
  owner?: string
  updatedAt?: string
}

export const cartClaimSchema = checkoutSchema.required({ cartCommand: true, claimId: true, menuRevision: true }).extend({ reviewRef: reviewReference })
export type CartClaim = z.infer<typeof cartClaimSchema>

const target = z.strictObject({ orderId: z.uuid(), previous: z.uuid(), command: z.uuid() })
const newCommand = ({ command, previous }: z.infer<typeof target>) => command !== previous
export const recoverCartSchema = target.refine(newCommand)
export const releaseCartSchema = target.extend({
  reason: z.string().trim().min(1).max(240).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u).regex(/[\p{L}\p{N}\p{S}\p{P}]/u),
}).refine(newCommand)
export type RecoverCart = z.infer<typeof recoverCartSchema>
export type ReleaseCart = z.infer<typeof releaseCartSchema>

export class CartError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409) {
    super(message)
  }
}
