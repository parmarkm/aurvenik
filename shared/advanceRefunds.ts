import { z } from 'zod'
import { hasStaffPermission, type StaffRole } from './staff'
import { advanceMethod, type AdvanceReceipt } from './advances'

const details = { policyRevision: z.int().positive().optional(), directoryRevision: z.int().positive().optional(), id: z.uuid(), receipt: z.uuid() }
const reason = z.string().trim().min(1).max(200)
export const approveRefund = z.strictObject({
  ...details, action: z.literal('approve'), method: advanceMethod, reason, exception: reason.optional(),
})
export const recordRefund = z.strictObject({
  ...details, action: z.literal('record'), approval: z.uuid(),
  reference: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9./_-]+$/).optional(),
})

export const refundCommand = z.discriminatedUnion('action', [approveRefund, recordRefund])
export type RefundCommand = z.infer<typeof refundCommand>

type Stamp = { actor: string; at: string }
type Source = Pick<AdvanceReceipt, 'amount' | 'booking' | 'revision'>
export type RefundApproval = z.infer<typeof approveRefund> & Stamp & Source
export type RefundPayout = z.infer<typeof recordRefund> & Stamp & Source & Pick<RefundApproval, 'method'>
export type RefundEvent = RefundApproval | RefundPayout

export type RefundRow = {
  original: AdvanceReceipt
  approval?: RefundApproval
  payout?: RefundPayout
}

export function refundAccess(role: StaffRole | undefined, action: 'list' | RefundCommand['action']) {
  const approves = role === 'admin' || role === 'executive-chef'
  const records = !!role && hasStaffPermission(role, 'counter')
  return action === 'list' ? approves || records : action === 'approve' ? approves : records
}

export function refundPrompt(text: string) {
  const value = text.trim()
  if (/^(?:show|open|view) pre[ -]?order refunds[.!?]?$/i.test(value)) return { action: 'list' as const }
  const match = /^(approve|record) (?:an? )?advance refund for pre[ -]?order [B#]?([1-9]\d{0,7})[.!?]?$/i.exec(value)
  if (!match) return
  const action = match[1].toLowerCase() === 'approve' ? 'approve' : 'record'
  return { action, revision: Number(match[2]) }
}

export function mentionsAdvanceRefund(text: string) {
  return /\brefund\w*\b/i.test(text) && /\b(?:advance\w*|pre[ -]?order\w*)\b/i.test(text)
}
