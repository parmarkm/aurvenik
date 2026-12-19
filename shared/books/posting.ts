import { z } from 'zod'
import type { BookEntry } from './index'
import { day, periods } from './periods'

export const codeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9.-]{0,19}$/, 'Use a short account code.')
const line = z.strictObject({
  code: codeSchema, side: z.enum(['debit', 'credit']), paise: z.int().positive('Enter a positive amount.'),
})
export const posting = z.strictObject({
  kind: z.enum(['opening', 'journal']),
  date: day,
  narration: z.string().trim().min(1, 'Enter a narration.').max(250)
    .regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u, 'Use a single line.'),
  lines: z.array(line).min(2, 'Enter a debit and a credit.'),
})
export type Posting = z.infer<typeof posting>
export type Line = z.infer<typeof line>

// Convert the decimal digits directly so even the last paisa remains exact.
export function parsePaise(raw: string): number | undefined {
  const amount = raw.trim()
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(amount)) return
  const [whole, fraction = ''] = amount.split('.')
  const paise = Number(whole + fraction.padEnd(2, '0'))
  if (Number.isSafeInteger(paise) && paise > 0) return paise
}

export function totals(lines: Line[]) {
  const sums = { debit: 0, credit: 0 }
  for (const line of lines) sums[line.side] += line.paise
  return sums
}

function checkLines(entries: BookEntry[], lines: Line[]) {
  const chart = new Set(entries.flatMap(e => e.change.kind === 'account' ? [e.change.code] : []))
  if (lines.some(l => !chart.has(l.code))) return 'Choose an existing account on every line.'
  if (new Set(lines.map(l => l.code)).size !== lines.length) return 'Use each account only once.'
  const { debit, credit } = totals(lines)
  if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit)) return 'The total is too large.'
  if (debit !== credit) return 'Debits and credits must balance exactly.'
}

export function checkPosting(entries: BookEntry[], change: Posting) {
  if (change.kind === 'journal') {
    if (!periods(entries).some(p => p.start <= change.date && change.date <= p.end)) {
      return 'Choose a posting date in an open accounting period.'
    }
    return checkLines(entries, change.lines)
  }
  const first = periods(entries)[0]
  if (!first) return 'Open an accounting period before posting.'
  if (entries.some(e => e.change.kind === 'opening')) return 'Opening balances have already been recorded.'
  if (entries.some(e => e.change.kind === 'journal')) return 'An opening cannot be added after a journal.'
  if (first.start !== change.date) return 'Post opening balances on the first day of the first period.'
  return checkLines(entries, change.lines)
}
