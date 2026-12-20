import { expect, test } from 'vitest'
import type { InventoryView } from '../inventory'
import type { MaterialItem } from '../materialCatalog'
import type { MaterialBill } from '../materialBills'
import { historyIndex, priceHistory, stockoutDays } from './history'
import { usableLots } from './projection'

const item: MaterialItem = { code: 'ING-0001', name: 'Flour', kind: 'ingredient', source: 'starter', category: 'Dry' }
const today = '2026-12-12'
const receivedAt = '2026-12-10T08:00:00Z'
const expiry = '2026-12-16'
const receiptId = crypto.randomUUID()
const lot = { receiptId, receivedAt, expiry, code: item.code, remaining: 0.5, expired: false }
const view: InventoryView = { balances: [], movements: [], lots: [lot], reviews: [], revision: '1' }
const demand = { today, sales: [], plans: [], linkedCodes: [] }

function split(invoiceNumber: string, quantity: number): MaterialBill {
  const line = { ...item, expiry, receiptId, quantity, amount: 100, tax: 5 }
  return {
    operationId: crypto.randomUUID(), matched: true, supplier: 'Mill', invoiceDate: today, invoiceNumber,
    receivedAt: today, receivedBy: 'chef', lines: [line], subtotal: 100, total: 105, tax: 5,
  }
}

test('AI planning counts a delivery once before and after split matching, using the physical arrival for shelf life', () => {
  const invoices = [split('A', 0.125), split('B', 0.375)]
  for (const bills of [[], invoices]) {
    expect(usableLots(view, bills).get(item.code)).toEqual([{ expiry, quantity: 0.5 }])
    const history = historyIndex([item], view, bills, demand).get(item.code)!
    expect(history.lifetimes).toEqual([{ day: '2026-12-10', days: 7 }])
    expect(priceHistory(history, item.kind)).toEqual(bills.length ? [{ day: today, rate: 400000 }] : [])
  }
})

test('milligram arithmetic does not leave the last unit available after a fractional issue', () => {
  const changes = new Map([['2026-12-10', 0.1], ['2026-12-11', 0.2], [today, -0.3]])
  expect(stockoutDays(changes)).toEqual([today])
})
