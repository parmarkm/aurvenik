import { z } from 'zod'
import { cardId } from '../modules/membership'
import { checkoutSchema } from './contracts'
import { normalizePhone, privacyNotice } from './customers'

export const memberSetup = z.strictObject({
  missing: z.enum(['company', 'outlet']).nullable(),
  reader: z.enum(['nuark', 'practice', 'unavailable']),
})
export type MemberSetup = z.infer<typeof memberSetup>

export const memberBasket = checkoutSchema.omit({ claimId: true }).extend({
  menuRevision: checkoutSchema.shape.menuRevision.unwrap(),
  holdRevision: z.int().nonnegative().optional(),
}).refine(value => value.holdRevision === undefined || !value.cartCommand)

export const memberLookup = z.strictObject({
  method: z.enum(['qr', 'barcode', 'id', 'mobile']),
  value: z.string().min(1).max(48).regex(/^[ -~]+$/),
}).transform(({ method, value }, ctx) => {
  const exact = method === 'mobile' ? normalizePhone(value) : cardId(value)
  if (exact) return { method, value: exact }
  ctx.addIssue({ code: 'custom', message: 'Use one full member ID or verified mobile.' })
  return z.NEVER
})

// A cashier can identify the presenter before adding a line. Quotes and payments
// retain the non-empty checkout contract.
const identification = memberBasket.safeExtend({
  items: z.array(memberBasket.shape.items.element).max(100)
    .refine(items => new Set(items.map(item => item.productId)).size === items.length),
}).refine(basket => basket.items.length > 0 || (!basket.cartCommand && basket.holdRevision === undefined))

const search = {
  basket: identification, lookup: memberLookup, notice: z.literal(privacyNotice.notice), adult: z.literal(true), consent: z.literal(true),
}
export const memberRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('find'), ...search }),
  z.strictObject({ action: z.literal('verify'), ...search, reviewRef: z.uuid(), matched: z.literal(true) }),
  z.strictObject({ action: z.literal('end'), basket: identification, reviewRef: z.uuid() }),
])
export type MemberRequest = z.infer<typeof memberRequest>

export const memberResult = z.union([
  z.strictObject({
    status: z.enum(['match', 'verified']), maskedCard: z.string().regex(/^NUARK-•••[A-Z0-9]{3}$/),
    details: z.strictObject({
      displayName: z.string().min(1).max(100), preferences: z.array(z.string().min(1).max(80)).max(6),
      rateBps: z.int().min(1000).max(2000), checkout: z.boolean(),
    }).optional(),
    wallet: z.enum(['primary', 'family']), reviewRef: z.uuid(), seconds: z.int().positive().max(300),
  }),
  z.strictObject({ status: z.literal('unavailable'), reason: z.enum(['offline', 'unconfirmed', 'changed', 'occupied']) }),
  z.strictObject({ status: z.literal('ended') }),
])
export type MemberResult = z.infer<typeof memberResult>
