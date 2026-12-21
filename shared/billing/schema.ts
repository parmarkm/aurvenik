import { z } from 'zod'
import { mappingSchema } from '../billingJournal'
import { CompanyError } from '../company'
import { customerSchema, privacyNotice } from '../customers'
import { activityNames, states } from '../siteOptions'

const terms = z.strictObject({
  advance: z.enum(['none', 'booking', 'before-pickup']), days: z.int().min(0).max(365),
})
const policy = z.strictObject({ mapping: mappingSchema, terms })
const activities = Object.keys(activityNames) as (keyof typeof activityNames)[]
const line = z.strictObject({
  productId: z.string().min(1).max(64), quantity: z.int().min(1).max(99),
  activity: z.enum(activities), supply: z.enum(['goods', 'restaurant']),
  inclusive: z.boolean(), discount: z.int().nonnegative(),
  place: z.enum(['delivery', 'handover', 'performance']),
  placeState: z.string().refine(code => Object.hasOwn(states, code)),
})

const order = z.strictObject({
  siteId: z.uuid(), market: z.enum(['retail', 'wholesale']),
  channel: z.enum(['dine-in', 'takeaway', 'delivery', 'phone', 'zomato', 'swiggy']),
  settlement: z.enum(['cash', 'credit']), lines: z.array(line).min(1).max(30),
  buyer: customerSchema.shape.profile.shape.business,
  consent: z.literal(privacyNotice.notice).optional(), receipt: z.int32().positive().optional(),
})
const reason = z.string().trim().normalize().max(200).regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u)
  .regex(/[\p{L}\p{N}]/u)
const original = z.uuid()
const adjustment = { original, reason, line: z.int().min(1).max(30), amount: z.int().min(1).max(200_000_000_000_000) }
const change = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('setup'), policy }),
  z.strictObject({ kind: z.literal('issue'), order }),
  z.strictObject({ kind: z.literal('preorder'), order, readyAt: z.iso.datetime() }),
  z.strictObject({ kind: z.literal('fulfil'), original }),
  z.strictObject({ kind: z.literal('cancel'), original, reason }),
  z.strictObject({ kind: z.literal('credit'), ...adjustment }),
  z.strictObject({ kind: z.literal('debit'), ...adjustment }),
])

export const billDraftSchema = z.strictObject({
  id: z.uuid(), revision: z.int32().nonnegative(), companyId: z.uuid(), change,
})
export const billApprovalSchema = billDraftSchema.extend({ proof: z.string().regex(/^[a-f0-9]{64}$/) })
export type Terms = z.infer<typeof terms>
export type Policy = z.infer<typeof policy>
export type BillLine = z.infer<typeof line>
export type BillOrder = z.infer<typeof order>
export type BillChange = z.infer<typeof change>
export type BillDraft = z.infer<typeof billDraftSchema>
export type BillApproval = z.infer<typeof billApprovalSchema>

export function check(value: unknown, message: string): asserts value {
  if (!value) throw new CompanyError(message, 400)
}
