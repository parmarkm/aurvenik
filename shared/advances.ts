import { z } from 'zod'
import { parsePaise } from './books/posting'

export const advanceMethod = z.enum(['cash', 'upi', 'card'])
export type AdvanceMethod = z.infer<typeof advanceMethod>

export const advanceDraft = z.strictObject({
  id: z.uuid(),
  booking: z.uuid(),
  method: advanceMethod,
  amount: z.int().positive().max(200_000_000_000_000),
})
export const advanceApproval = advanceDraft.extend({ proof: z.string().regex(/^[a-f0-9]{64}$/) })
export type AdvanceDraft = z.infer<typeof advanceDraft>
export type AdvanceApproval = z.infer<typeof advanceApproval>

export type AdvanceReceipt = AdvanceDraft & { revision: number; actor: string; at: string }
export type AdvanceBooking = {
  id: string; revision: number; readyAt: string; timing: 'booking' | 'before-pickup'
  received: number; status: 'open' | 'applied' | 'refund-due'
}
export type AdvanceReview = {
  draft: AdvanceDraft; proof: string; revision: number; total: number; received: number; remaining: number
}
export type AdvanceView = { bookings: AdvanceBooking[]; receipts: AdvanceReceipt[]; refunded?: string[] }

export function advancePrompt(text: string) {
  if (/^(?:show|open|view) pre[ -]?order advances[.!?]?$/i.test(text.trim())) return { action: 'list' as const }
  const match = /^(?:review|record) (?:a )?(?:₹ ?)?(\d{1,10}(?:\.\d{1,2})?) advance for pre[ -]?order [B#]?([1-9]\d{0,7})[.!?]?$/i.exec(text.trim())
  if (!match) return
  const amount = parsePaise(match[1])
  if (amount) return { action: 'receive' as const, revision: Number(match[2]), amount }
}

export function mentionsAdvance(text: string) {
  return /\badvances?\b.*\bpre[ -]?order\b|\bpre[ -]?order advances?\b/i.test(text)
}
