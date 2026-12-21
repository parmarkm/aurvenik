import { check } from './schema'
import type { BillDocument, BillEntry } from './types'

const series = { invoice: 'TI', supply: 'BS', credit: 'CN', debit: 'DN' }

function year(date: string) {
  return Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0)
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
  check(sequence <= 999_999, 'Review the exhausted document series.')
  return series[kind] + '/' + fiscal + '/' + String(sequence).padStart(6, '0')
}

export function dueDate(date: string, days: number) {
  const when = new Date(date + 'T00:00:00Z')
  when.setUTCDate(when.getUTCDate() + days)
  check(when.getUTCFullYear() <= 9999, 'Choose an earlier due date.')
  return when.toISOString().slice(0, 10)
}
