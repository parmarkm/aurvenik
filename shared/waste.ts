import { z } from 'zod'
import { countedPieces, transferFields } from './transfer'

export const wasteLocation = z.enum(['bakery', 'outlet'])
export type WasteLocation = z.infer<typeof wasteLocation>
export const wasteInputSchema = z.strictObject({
  operationId: z.uuid(),
  quantity: z.int().min(1).max(999),
  reason: z.string().trim().min(1).max(240),
  photo: z.string().trim().min(1),
  expiredTransfer: z.literal(true).optional(),
  ...transferFields,
}).refine(countedPieces).refine(input => {
  if (input.pieces && !input.dispatchId) return false
  return !input.dispatchId || input.expiredTransfer
})
export type WasteInput = z.infer<typeof wasteInputSchema>
export const wasteDecisionSchema = z.enum(['approved', 'rejected'])
export type WasteDecision = z.infer<typeof wasteDecisionSchema>
export type DispatchLink = { dispatchId: string; quantity: number; pieces?: number[] }
export type WasteRecord = Omit<WasteInput, 'photo'> & {
  location: WasteLocation
  dispatchLinks?: DispatchLink[]
  status: 'pending' | WasteDecision
  reportedAt: string
  reportedBy: string
  decidedAt?: string
  decidedBy?: string
}

export function blockedWaste(plan: { waste?: WasteRecord[] }, location: WasteLocation) {
  return plan.waste?.reduce((total, item) => total + (
    item.location === location && item.status !== 'rejected' ? item.quantity : 0
  ), 0) ?? 0
}

export function approvedWaste(plan: { waste?: WasteRecord[] }, location: WasteLocation) {
  return plan.waste?.reduce((total, item) => total + (
    item.location === location && item.status === 'approved' ? item.quantity : 0
  ), 0) ?? 0
}
