import { z } from 'zod'
import { billInputSchema } from '../materialBills'
import { creditChangeSchema } from '../inputCredit'
import { mappingSchema } from '../payableJournal'

const amount = z.int().positive().max(200_000_000_000_000)
const text = z.string().trim().normalize().max(200).regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u)
  .regex(/[\p{L}\p{N}]/u)
const date = z.iso.date().refine(s => !s.startsWith('0000'))
const billId = z.uuid(), receiptId = z.uuid(), reference = billInputSchema.shape.invoiceNumber
const destination = z.enum(['inventory', 'production', 'expense'])
const stamp = { date, reason: text }
const memo = { ...stamp, reference, billId, destination }
const line = { date, billId, receiptId, destination }
const [review, claim, reverse, reclaim] = creditChangeSchema.options
const change = z.discriminatedUnion('action', [
  z.strictObject({ ...stamp, action: z.literal('setup'), mapping: mappingSchema }),
  z.strictObject({ ...stamp, action: z.literal('accrue'), receiptId, amount }),
  z.strictObject({
    ...stamp, action: z.literal('postBill'), billId, destination, siteId: z.uuid(), due: date, evidence: text,
    supplierGstin: z.string().trim().toUpperCase().regex(/^(?:\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9])?$/),
    checkId: z.uuid().optional(),
  }),
  z.strictObject({ ...stamp, action: z.literal('payment'), billId, reference, amount }),
  z.strictObject({ ...stamp, action: z.literal('advance'), supplier: billInputSchema.shape.supplier, reference, amount }),
  z.strictObject({ ...stamp, action: z.literal('applyAdvance'), advanceId: z.uuid(), billId, reference, amount }),
  z.strictObject({ ...memo, action: z.literal('credit'), amount }),
  z.strictObject({ ...memo, action: z.literal('debit'), amount }),
  z.strictObject({ ...memo, action: z.literal('return'), receiptId, quantity: z.number().positive().max(100_000_000) }),
  review.extend({ ...line, checkId: z.uuid().optional() }), claim.extend(line), reverse.extend(line), reclaim.extend(line),
])

export const payableSchema = z.strictObject({
  operationId: z.uuid(), companyId: z.uuid(), revision: z.int32().nonnegative(), token: z.string().regex(/^[a-f0-9]{64}$/),
  change,
})

export type PayableInput = z.infer<typeof payableSchema>
export type PayableChange = PayableInput['change']
export type Change<A extends PayableChange['action']> = Extract<PayableChange, { action: A }>

export class PayableError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 = 400) { super(message) }
}

export function requireFact(value: unknown, message: string): asserts value {
  if (!value) throw new PayableError(message)
}
