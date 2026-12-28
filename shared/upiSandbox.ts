import { z } from 'zod'
import { cartClaimSchema } from './carts'

export const upiAttemptId = z.uuid()
export const sandboxUpiStart = z.strictObject({ id: upiAttemptId, order: cartClaimSchema })
export const sandboxUpiDecision = z.strictObject({ id: upiAttemptId, outcome: z.enum(['confirmed', 'failed']) })

export type SandboxUpiStart = z.infer<typeof sandboxUpiStart>
export type SandboxUpiDecision = z.infer<typeof sandboxUpiDecision>
export type SandboxUpiStatus = 'pending' | 'confirmed' | 'failed' | 'cancelled' | 'expired'
export type SandboxUpiView = {
  id: string; amount: number; currency: 'INR'; expiresAt: string; status: SandboxUpiStatus
}

export function sandboxOwnerPrompt(text: string) {
  return /^(?:open|show|view) (?:the )?sandbox upi simulator[.!?]?$/i.test(text.trim())
}

export function mentionsSandboxUpi(text: string) {
  return /\bsandbox\b.*\bupi\b|\bupi\b.*\bsandbox\b/i.test(text)
}
