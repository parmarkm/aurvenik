import { hasCredential } from './private'
import { billingPosting, originalPosting, reviewReversal, reversal } from './reverse'
import { checkPosting, codeSchema, posting } from './posting'
import { period, checkPeriod, lock, checkLock } from './periods'
import { z } from 'zod'
import type { Company } from '../company'

export const categories = ['asset', 'liability', 'equity', 'income', 'expense'] as const
export { codeSchema } from './posting'
export const labelSchema = z.string().trim().min(1, 'Enter a name.').max(100)
  .regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u, 'Use a single line.').transform(s => s.replace(/ +/g, ' '))

const account = z.strictObject({
  kind: z.literal('account'), code: codeSchema, name: labelSchema, category: z.enum(categories),
})

export const bookInputSchema = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), revision: z.int32().nonnegative(),
  change: z.discriminatedUnion('kind', [account, period, posting, reversal, lock]),
})

export type BookInput = z.infer<typeof bookInputSchema>
export type BookChange = BookInput['change']
export type BookEntry = BookInput & { actor: string; at: string }
export type Books = { company: Company | null; revision: number; entries: BookEntry[] }

export function accounts(entries: BookEntry[]) {
  return entries.flatMap(e => e.change.kind === 'account' ? [e.change] : [])
    .sort((a, b) => a.code.localeCompare(b.code))
}

export function validateChange(entries: BookEntry[], change: BookChange): string | undefined {
  if (change.kind === 'lock') return checkLock(entries, change)
  if (change.kind === 'reverse') {
    const target = originalPosting(entries, change.original)
    if (target && billingPosting(target)) return 'Review this sales adjustment in Billing.'
    return reviewReversal(entries, change)
  }
  if ('lines' in change) return checkPosting(entries, change)
  if (change.kind === 'period') return checkPeriod(entries, change)
  if (hasCredential(change.name)) return 'Remove credentials and bank details from the account name.'
  const chart = accounts(entries)
  if (chart.some(a => a.code === change.code)) return 'This account code is already in use.'
  if (chart.some(a => a.name.toLowerCase() === change.name.toLowerCase())) return 'Choose a distinct account name.'
}
