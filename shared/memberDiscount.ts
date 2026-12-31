import { z } from 'zod'
import { reviewReference } from './contracts'
import type { CounterTotal } from './counterTotal'
import { memberBasket } from './membership'

export const memberDiscountRequest = z.strictObject({
  basket: memberBasket,
  reviewRef: z.uuid(),
  previousQuote: reviewReference,
})
export type MemberDiscountRequest = z.infer<typeof memberDiscountRequest>

const money = z.int().nonnegative()
const tax = z.strictObject({ cgst: money, sgst: money, utgst: money, igst: money, cess: money })
const line = z.strictObject({
  productId: z.string(), name: z.string(), quantity: z.int().positive(), price: money,
  original: money, saving: money, eligible: z.boolean(),
  gst: z.strictObject({
    base: money, treatment: z.enum(['taxable', 'exempt', 'nil', 'non-gst']), gstBps: money, cessBps: money, tax,
  }).optional(),
})

const total = z.strictObject({
  version: z.literal(1), reviewRef: reviewReference.unwrap(), lines: z.array(line).min(1),
  original: money, saving: money, rateBps: z.int().positive(), payable: money,
  gst: z.strictObject({ base: money, eligibleNet: money, tax, rounding: z.int() }).optional(),
}) satisfies z.ZodType<CounterTotal>

export const memberDiscountResult = z.strictObject({
  quoteRef: reviewReference.unwrap(), seconds: z.int().positive().max(300),
  lifetime: money, extra: money, potential: money, remaining: money, total,
})
export type MemberDiscountResult = z.infer<typeof memberDiscountResult>
