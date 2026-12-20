import type { PayableBook } from '../../shared/payables'
import { sameName } from './navigation'
import { sources } from './sources'

export function sum<T>(items: T[], get: (row: T) => number) {
  return items.reduce((total, row) => total + BigInt(get(row)), 0n)
}

export function statement(book: PayableBook, filter?: string) {
  const { names, rows, lots, paidAhead } = sources(book)
  const supplier = names.find(name => sameName(name, filter ?? ''))
  const include = (value?: string) => !filter || !!value && sameName(value, filter)
  const invoices = rows.filter(row => include(row.bill.supplier))
  const posted = invoices.filter(row => row.posted)
  const unposted = invoices.filter(row => !row.posted)
  const advances = paidAhead.filter(item => include(item.supplier))
  const deliveries = lots.filter(lot => include(lot.supplier))
  const tax = posted.flatMap(row => row.taxes.map(({ credit, receiptId }) => ({ row, credit, receiptId })))
  const history = book.entries.filter(e => include(e.effect.supplier))
  return { supplier, names, posted, unposted, advances, deliveries, tax, history }
}

export type Report = ReturnType<typeof statement>
