import { expect, test } from 'vitest'
import type { MaterialItem } from '../../shared/materialCatalog'
import { filtered, netAmount, stockLots, stockRows, type Selection } from './stockBook'

const sugar: MaterialItem = { code: 'A', name: 'Sugar', kind: 'ingredient', source: 'starter', category: 'Sweets' }
const salt: MaterialItem = { ...sugar, name: 'Salt', code: 'B', reorderLevel: 100, hsn: '2501' }
const cup: MaterialItem = { ...sugar, name: 'Cup', code: 'C', kind: 'packaging', source: 'custom', gtin: '4006381333931' }
const balance = {
  name: ' SALT ', kind: salt.kind, key: 'salt', received: 300, used: 100, pending: 0, disposed: 0,
  adjusted: 0, onHand: 200, available: 100, expired: 100,
}
const view = { balances: [balance], movements: [], reviews: [], revision: '1' }
const query: Selection = { filter: 'all', text: '', kind: '', category: '' }

test('shows balances first and measures the reorder threshold on usable stock', () => {
  const book = { view, items: [sugar, salt, cup], bills: [], settlements: [] }
  const rows = stockRows(book)
  expect(stockRows(book)).toEqual(rows)
  expect(rows[0]).toEqual({ item: salt, balance, low: true })
  for (const filter of ['low', 'expired', 'tracked', 'available'] as const) {
    expect(filtered(rows, { ...query, filter })).toEqual([rows[0]])
  }
  expect(filtered(rows, { ...query, text: '2501' })).toEqual([rows[0]])
  expect(filtered(rows, { ...query, kind: 'ingredient', text: '4006381333931' })).toEqual([])
  expect(filtered(rows, { ...query, text: '04006381333931' })[0].item).toBe(cup)
  expect(filtered(rows, { ...query, filter: 'custom', text: '4006381333931' })[0].item).toBe(cup)
})

test('values remaining quantities from the exact invoice amount before tax, rounding per lot', () => {
  expect(netAmount({ quantity: 3, amount: 100 }, 2)).toBe(67)
  expect(netAmount({ quantity: 2, amount: 1 }, 1)).toBe(1)
  expect(netAmount({ quantity: 5, amount: 1 }, 0)).toBe(0)
  expect(netAmount({ quantity: 100_000_000, amount: 999_999_999_999 }, 50_000_000)).toBe(500_000_000_000)
})

test('site invoices never duplicate physical lots in the original stock book', () => {
  const line = { ...sugar, quantity: 0.25, receiptId: 'one', amount: 100, tax: 5 }
  const matched = {
    operationId: 'abc', supplier: 'Mill', invoiceDate: '2026-01-10', invoiceNumber: 'A',
    receivedAt: '2026-01-10', receivedBy: 'chef', lines: [line], matched: true as const, subtotal: 100, total: 105, tax: 5,
  }
  const book = { view, items: [sugar], settlements: [], bills: [matched, { ...matched, invoiceNumber: 'B' }] }
  expect(stockLots(book)).toEqual([])
  expect(netAmount(line, 0.125)).toBe(50)
})
