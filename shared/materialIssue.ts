import { z } from 'zod'
import { materialReceiptSchema } from './materials'

export const materialIssueSchema = materialReceiptSchema.extend({
  revision: z.string().min(1).max(128),
  reason: z.string().trim().normalize().min(1).max(200)
    .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u).regex(/[\p{L}\p{N}]/u),
})

export type MaterialIssue = z.infer<typeof materialIssueSchema>
