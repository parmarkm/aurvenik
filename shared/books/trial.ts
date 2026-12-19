import { accounts, type Books, type BookEntry } from './index'
import { lockFor, periods } from './periods'
import { reversedPosting } from './reverse'
import type { Line } from './posting'

type Interval = { start: string; end: string }
export type TrialRow = {
  code: string; name: string; start: bigint; debit: bigint; credit: bigint; end: bigint; sources: BookEntry[]
}

function addLine(row: TrialRow, line: Line, source: BookEntry, brought: boolean) {
  const value = BigInt(line.paise)
  const signed = line.side === 'debit' ? value : -value
  if (brought) row.start += signed
  else row[line.side] += value
  row.end += signed
  row.sources.push(source)
}

function accountRows(entries: BookEntry[], period?: Interval) {
  const rows = new Map<string, TrialRow>()
  for (const { code, name } of accounts(entries)) {
    rows.set(code, { code, name, start: 0n, debit: 0n, credit: 0n, end: 0n, sources: [] })
  }
  for (const source of entries) {
    const change = source.change
    const opening = change.kind === 'opening'
    if (!period && !opening) continue
    if (change.kind === 'account' || change.kind === 'period' || change.kind === 'lock') continue
    if (period && change.date > period.end) continue
    const posting = change.kind === 'reverse' ? reversedPosting(entries, change) : change
    if (!posting) throw new Error('Missing original posting.')
    const brought = opening || !period || posting.date < period.start
    for (const line of posting.lines) {
      const account = rows.get(line.code)
      if (!account) throw new Error('Missing ledger account.')
      addLine(account, line, source, brought)
    }
  }
  return [...rows.values()]
}

function totals(rows: TrialRow[]) {
  const sum = { startDebit: 0n, startCredit: 0n, debit: 0n, credit: 0n, endDebit: 0n, endCredit: 0n }
  for (const row of rows) {
    if (row.start > 0n) sum.startDebit += row.start
    else sum.startCredit -= row.start
    sum.debit += row.debit
    sum.credit += row.credit
    if (row.end > 0n) sum.endDebit += row.end
    else sum.endCredit -= row.end
  }
  return sum
}

// The authenticated snapshot is the sole source. Keep cumulative sums exact beyond safe Number range.
export function trialBalance(books: Books, scope: string) {
  if (!books.company) return
  const companyId = books.company.id
  const entries = books.entries.filter(entry => entry.companyId === companyId)
  const period = periods(entries).find(item => item.start === scope)
  if (scope !== 'opening' && !period) return
  const rows = accountRows(entries, period)
  const total = totals(rows)
  const balanced = total.startDebit === total.startCredit && total.debit === total.credit && total.endDebit === total.endCredit
  const opening = entries.find(row => row.change.kind === 'opening')?.change
  const cutover = opening?.kind === 'opening' ? opening.date : undefined
  const locked = !!(period && lockFor(entries, period.start))
  return { rows, total, period, balanced, cutover, locked, revision: books.revision }
}

export type Trial = NonNullable<ReturnType<typeof trialBalance>>
