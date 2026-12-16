import { z } from 'zod'
import { batchInputSchema } from './batches'

export const purchaseSchema = batchInputSchema.pick({
  operationId: true, menuRevision: true, productId: true, quantity: true, manufactured: true,
}).extend({
  expiry: z.iso.date(),
  lot: z.string().trim().normalize().min(1).max(64)
    .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u, 'Use a single line for the supplier lot.'),
}).refine(input => input.expiry >= input.manufactured, {
  path: ['expiry'], message: 'Expiry cannot be earlier than manufacture.',
})

export type PurchaseInput = z.infer<typeof purchaseSchema>
