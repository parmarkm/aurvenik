import { z } from 'zod'
import type { BookEntry } from './index'

export const day = z.iso.date('Enter a valid calendar date.').refine(d => !d.startsWith('0000'), 'Choose a valid year.')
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
  const overlap = periods(entries).find(p => value.start <= p.end && p.start <= value.end)
  if (overlap) return 'Dates overlap the period ' + overlap.start + ' – ' + overlap.end + '.'
}

export function postingDateError(entries: BookEntry[], date: string) {
  const period = periods(entries).find(p => p.start <= date && date <= p.end)
  if (!period) return 'Choose a posting date in an open accounting period.'
}
