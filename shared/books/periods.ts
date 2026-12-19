import { z } from 'zod'
import type { BookEntry } from './index'

export const day = z.iso.date('Enter a valid calendar date.').refine(d => !d.startsWith('0000'), 'Choose a valid year.')
export const reason = z.string().trim().min(1, 'Enter a reason.').max(250)
  .regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u, 'Use a single line.')
export const lock = z.strictObject({ kind: z.literal('lock'), start: day, reason })
export type Lock = z.infer<typeof lock>
export const period = z.strictObject({ kind: z.literal('period'), start: day, end: day })
export type Period = z.infer<typeof period>

export function periods(entries: BookEntry[]) {
  return entries.flatMap(e => e.change.kind === 'period' ? [e.change] : [])
    .sort((a, b) => a.start.localeCompare(b.start))
}

export function checkPeriod(entries: BookEntry[], value: Period) {
  if (value.start > value.end) return 'End date must be on or after the start date.'
  if (entries.some(e => e.change.kind === 'opening' && value.start < e.change.date)) {
    return 'Periods cannot start before the recorded opening balances.'
  }
  if (periods(entries).some(p => value.start <= p.end && lockFor(entries, p.start))) {
    return 'New periods must follow the last locked period.'
  }
  const overlap = periods(entries).find(p => value.start <= p.end && p.start <= value.end)
  if (overlap) return 'Dates overlap the period ' + overlap.start + ' – ' + overlap.end + '.'
}

export function postingDateError(entries: BookEntry[], date: string) {
  const period = periods(entries).find(p => p.start <= date && date <= p.end)
  if (!period) return 'Choose a posting date in an open accounting period.'
  if (lockFor(entries, period.start)) return 'This accounting period is locked. Choose an open posting date.'
}

export function lockFor(entries: BookEntry[], start: string) {
  const result = entries.find(row => row.change.kind === 'lock' && row.change.start === start)
  return result?.change.kind === 'lock' ? result.change : undefined
}

export function firstOpen(entries: BookEntry[]) {
  return periods(entries).find(p => !lockFor(entries, p.start))
}

export function checkLock(entries: BookEntry[], change: Lock) {
  if (lockFor(entries, change.start)) return 'This accounting period is already locked.'
  if (firstOpen(entries)?.start !== change.start) return 'Choose the earliest open accounting period.'
}
