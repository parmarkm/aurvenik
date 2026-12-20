import { z } from 'zod'
import type { TaxComponents } from '../../modules/tax/index'

const label = (length: number) => z.string().trim().normalize().max(length)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u).regex(/[\p{L}\p{N}]/u)

const evidence = { evidence: label(240), reason: label(240) }
const review = z.strictObject({
  action: z.literal('reviewITC'), ...evidence,
  use: z.enum(['eligible', 'shared', 'blocked', 'pending']),
  eligible: z.int().nonnegative(),
  statement: z.enum(['matched', 'missing', 'mismatch', 'na']),
  ims: z.enum(['accepted', 'pending', 'rejected', 'na']),
  reviewer: label(100),
  due: z.iso.date().refine(day => !day.startsWith('0000')),
})
const movement = { ...evidence, amount: z.int().positive() }
export const creditChangeSchema = z.discriminatedUnion('action', [
  review,
  z.strictObject({ action: z.literal('claimITC'), ...movement }),
  z.strictObject({ action: z.literal('reverseITC'), ...movement }),
  z.strictObject({ action: z.literal('reclaimITC'), ...movement }),
])

export type CreditChange = z.infer<typeof creditChangeSchema>
export type CreditReview = z.infer<typeof review>

export const buckets = ['pending', 'eligible', 'claimed', 'reversed', 'blocked'] as const
export type Bucket = typeof buckets[number]
export type Amounts = Record<Bucket, number>
export type Distribution = Record<Bucket, TaxComponents>
export type Balance = Amounts & { tax: number; components?: TaxComponents; breakdown?: Distribution }

// The review records what the reviewer actually saw. Returns do not rewrite it.
// A fixed allocation basis prevents drift when several credits reduce the same line.
export type CreditState = Balance & { review?: CreditReview; basis?: Balance }
