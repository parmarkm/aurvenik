import { z } from 'zod'
import type { BookEntry } from './index'
import type { Line } from './posting'
import { day, postingDateError, reason } from './periods'

export const reversal = z.strictObject({ kind: z.literal('reverse'), original: z.int32().positive(), date: day, reason })
export type Reversal = z.infer<typeof reversal>

export function reversedBy(entries: BookEntry[], original: number) {
  return entries.find(e => e.change.kind === 'reverse' && e.change.original === original)
}

export function originalPosting(entries: BookEntry[], original: number) {
  const change = entries.find(e => e.revision === original)?.change
  return change && 'lines' in change ? change : undefined
}

export function payablePosting(change: BookEntry['change']) {
  return change.kind === 'journal' && 'source' in change && change.source === 'payables'
}

export function billingPosting(change: BookEntry['change']) {
  return change.kind === 'journal' && 'source' in change && change.source === 'billing'
}

export function reviewReversal(entries: BookEntry[], change: Reversal) {
  const target = originalPosting(entries, change.original)
  if (target && payablePosting(target)) return 'Review this supplier adjustment in Payables.'
  if (target && billingPosting(target)) return 'Select a posted opening or journal.'
  return checkReversal(entries, change)
}

export function checkReversal(entries: BookEntry[], change: Reversal) {
  const target = originalPosting(entries, change.original)
  if (!target) return 'Select a posted opening or journal.'
  if (reversedBy(entries, change.original)) return 'This entry is already reversed.'
  if (target.date > change.date) return 'The reversal date cannot precede the original posting.'
  return postingDateError(entries, change.date)
}

// Only immutable original lines determine the correction. A reversal never accepts line input.
export function reversedPosting(entries: BookEntry[], change: Reversal) {
  const target = originalPosting(entries, change.original)
  if (!target) return
  const lines = target.lines.map((line): Line => ({
    ...line, side: line.side === 'debit' ? 'credit' : 'debit',
  }))
  return { date: change.date, narration: change.reason, lines }
}
