import { z } from 'zod'
import { completion, pickupIdentity } from '../billing/pickup'
import type { Authority } from './index'

const line = z.strictObject({ productId: z.string().min(1).max(64), quantity: z.int().min(1).max(99) })
const reference = z.int().min(1).max(2147483647)
const book = z.strictObject({
  kind: z.literal('book'), readyAt: z.iso.datetime(), buyer: pickupIdentity,
  items: z.array(line).min(1).max(30).refine(rows => rows.length === new Set(rows.map(row => row.productId)).size),
})
export const counterDraft = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), outletId: z.uuid(), revision: z.int().positive(),
  change: z.discriminatedUnion('kind', [
    book,
    z.strictObject({ kind: z.literal('cancel'), reference, reason: z.string().trim().min(1).max(200) }),
    z.strictObject({ kind: z.literal('fulfil'), reference, completion: completion.optional() }),
  ]),
})
export const counterApproval = counterDraft.extend({ proof: z.string().regex(/^[a-f0-9]{64}$/) })
export const handoverApproval = z.strictObject({
  id: z.uuid(), reference, proof: counterApproval.shape.proof, confirmed: z.literal(true),
})
export type HandoverApproval = z.infer<typeof handoverApproval>
export const counterLookup = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['cancel', 'fulfil', 'pickup']), reference }),
  z.strictObject({ kind: z.literal('recover'), id: z.uuid() }),
])
export type PickupDraft = z.infer<typeof counterDraft>
export type PickupApproval = z.infer<typeof counterApproval>
export type Lookup = z.infer<typeof counterLookup>
export type PickupView = Authority & {
  outlet: string; items: { id: string; name: string; price: number }[]
}
export type BookingStatus = {
  outlet?: string; timing?: 'booking' | 'before-pickup' | 'none'
  reference: number; readyAt: string; state: 'open' | 'cancelled' | 'fulfilled'
  handoverProof?: string; handedOverAt?: string; adjusted?: boolean
  receipt?: number; items?: { name: string; quantity: number }[]
  needsAddress?: boolean; needsPin?: boolean; handover?: boolean
}
export type PickupReview = {
  lines: { name: string; quantity: number; price: number }[]
  readyAt: string; total?: number; advance: number; timing: 'booking' | 'none' | 'before-pickup'
  proof: string
}
