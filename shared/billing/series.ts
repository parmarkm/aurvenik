import { check } from './schema'
import type { BillDocument, BillEntry, CounterSeries } from './types'

const series = { invoice: 'TI', supply: 'BS', credit: 'CN', debit: 'DN' }

function year(date: string) {
  return Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0)
}

export function prefix(kind: BillDocument['kind'], date: string) {
  return series[kind] + '/' + year(date) + '/'
}

function serial(kind: BillDocument['kind'], date: string, sequence: number) {
  check(sequence > 0 && sequence <= 999_999, 'Review the exhausted document series.')
  return prefix(kind, date) + String(sequence).padStart(6, '0')
}

// The indexed counter read supplies the last committed serial, never a
// client-proposed next number. Bill dates within one series cannot go back.
export function nextCounterNumber(state: CounterSeries, gstin: string, kind: 'invoice' | 'supply', date: string) {
  check(state.gstin === gstin, 'Review the POS registration.')
  const last = state[kind]
  if (!last) return serial(kind, date, 1)
  check(last.date <= date, 'Review billing dates before issuing another document in this series.')
  const prior = Number(last.number.slice(-6))
  check(last.number === serial(kind, date, prior), 'Review the previous fiscal number.')
  return serial(kind, date, prior + 1)
}

// Re-evaluated against committed entries inside the posting transaction.
// A preview, a failed approval or a reprint cannot consume a serial.
export function nextNumber(entries: BillEntry[], gstin: string, kind: BillDocument['kind'], date: string) {
  const fiscal = year(date)
  let sequence = 1
  for (const { document: doc } of entries) {
    if (!doc || doc.kind !== kind || doc.result.registration.gstin !== gstin || year(doc.date) !== fiscal) continue
    check(doc.date <= date, 'Review billing dates before issuing another document in this series.')
    sequence++
  }
  return serial(kind, date, sequence)
}

export function dueDate(date: string, days: number) {
  const when = new Date(date + 'T00:00:00Z')
  when.setUTCDate(when.getUTCDate() + days)
  check(when.getUTCFullYear() <= 9999, 'Choose an earlier due date.')
  return when.toISOString().slice(0, 10)
}
