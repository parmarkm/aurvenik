import { z } from 'zod'
import { hasStaffPermission, type StaffRole } from '../staff'

export const receiptNumber = z.int().positive().max(2147483647)
export const returnRequest = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('approve'), receipt: receiptNumber,
    reason: z.enum(['quality', 'wrong-order', 'customer-request']),
    disposition: z.enum(['quarantined', 'not-returned']),
  }),
  z.strictObject({
    action: z.literal('record'), receipt: receiptNumber,
    reference: z.string().trim().regex(/^[A-Za-z0-9./_-]{1,80}$/).optional(),
  }),
])

export const returnConfirmation = z.strictObject({
  id: z.uuid().toLowerCase(), request: returnRequest,
  proof: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.literal(true),
})

export type ReturnRequest = z.infer<typeof returnRequest>
export type ReturnConfirmation = z.infer<typeof returnConfirmation>
export type ReturnSummary = { receipt: number; invoice: string; total: number; approvedAt: string }
type Approval = Extract<ReturnRequest, { action: 'approve' }>
export type ReturnView = {
  receipt: number
  invoice: string
  outlet: string
  soldAt: string
  lines: { name: string; quantity: number }[]
  batches?: { batch: number; quantity: number }[]
  total: number
  tender: { cash: number; upi: number; card: number }
  base: number
  tax: number
  credits: string[]
  approval?: Pick<Approval, 'reason' | 'disposition'> & { at: string }
  payout?: { at: string; journal: number; reference?: string }
}
export type ReturnReview = { request: ReturnRequest; view: ReturnView; proof: string }
export type ReturnAction = 'list' | 'lookup' | ReturnRequest['action']

export function returnAllowed(role: StaffRole | undefined, action: ReturnAction) {
  return !!role && (action === 'approve' ? role === 'admin' : hasStaffPermission(role, 'counter'))
}
