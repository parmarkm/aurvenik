import { expect, test } from 'vitest'
import { billTotals, type BillLine, type MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { localOperation, localOnly, permits } from '../../../shared/operations'
import { pricePrompt } from '../../../shared/materialPrices'
import { priceReport, priceRows, priceText, rateOf, startPrices, supplierNames } from './priceData'
import { nearestDay, pricePlot } from './pricePlot'

const flour: MaterialItem = {
  code: 'ING-0001', name: 'Wheat flour', kind: 'ingredient', category: 'Flours', source: 'starter',
}
const bag: MaterialItem = {
  code: 'PKG-0001', name: 'Bread bag', kind: 'packaging', category: 'Bags', source: 'custom',
}
const items = [flour, bag]

function line(item: MaterialItem, quantity: number, amount: number, lot: string): BillLine {
  const { name, code, kind } = item
  return { name, code, kind, quantity, amount, lot, receiptId: crypto.randomUUID(), tax: 50 }
}

function bill(invoiceDate: string, invoiceNumber: string, supplier: string, ...lines: BillLine[]): MaterialBill {
  return {
    invoiceDate, invoiceNumber, supplier, lines, ...billTotals(lines), operationId: crypto.randomUUID(),
    receivedAt: '2026-01-20T07:30:00Z', receivedBy: 'chef',
  }
}

const bills = [
  bill('2026-01-12', 'CM-2', 'CITY MILL', line(flour, 500, 3000, 'C')),
  bill('2026-01-01', 'CM-1', 'City Mill', line(flour, 250, 1500, 'A'), line(flour, 750, 2500, 'B'), line(bag, 3, 100, 'T')),
  bill('2026-01-12', 'N-1', 'North', line(flour, 1500, 15000, 'N')),
]
const filter = startPrices(items, bills)
const rows = priceRows(bills, filter)

test('combine lots on one invoice, keep other materials separate, order by invoice day and exclude tax', () => {
  expect(filter.code).toBe(flour.code)
  expect(rows).toHaveLength(3)
  expect(rows[0]).toMatchObject({ number: 'CM-1', quantity: 1000n, amount: 4000n })
  expect(rateOf(rows[0], 'ingredient')).toBe(4000)
  expect(priceRows(bills, filter)).toEqual(rows)
  expect(bills[0].invoiceNumber).toBe('CM-2')
})

test('daily graph and period average use total net spend divided by total quantity, not an average of averages', () => {
  const report = priceReport(rows, 'ingredient')
  expect(report?.days).toEqual([{ day: '2026-01-01', rate: 4000 }, { day: '2026-01-12', rate: 9000 }])
  expect(report?.average).toBeCloseTo(22000 / 3)
  expect(report?.change).toBe(125)
  expect(report?.unit).toBe('kg')
})

test('price prompt or manual controls select the same rows with inclusive dates and a normalized supplier', () => {
  const query = pricePrompt('Show price history for Wheat flour from CITY MILL between 2026-01-01 and 2026-01-12')
  const manual = { code: flour.code, supplier: 'city mill', from: '2026-01-01', to: '2026-01-12' }
  expect(startPrices(items, bills, query)).toEqual(manual)
  expect(priceRows(bills, manual).map(row => row.number)).toEqual(['CM-1', 'CM-2'])
  expect(supplierNames(bills)).toHaveLength(2)
  expect(priceRows(bills, { ...manual, from: '2026-01-12' })).toHaveLength(1)
  expect(priceRows(bills, { ...manual, to: '2026-01-11' })).toHaveLength(1)
  expect(startPrices(items, bills, pricePrompt('Show prices for ING-0001'))).toEqual(filter)
})

test('packaging rates use units, retain fractional paise and avoid false zero values', () => {
  const selected = startPrices(items, bills, pricePrompt('Show price movement for bread bag'))
  const report = priceReport(priceRows(bills, selected), 'packaging')
  expect(report?.average).toBeCloseTo(100 / 3)
  expect(report?.unit).toBe('unit')
  expect(priceText(100 / 3)).toBe('₹0.33')
  expect(priceText(0.5)).toBe('< ₹0.01')
})

test('unresolved items and suppliers never show rates for different purchases', () => {
  const ambiguous = [...items, { ...bag, name: flour.name }]
  expect(startPrices(ambiguous, bills, { item: flour.name }).code).toBe('')
  for (const text of ['Show prices for Flour', 'Show prices for Wheat flour from West']) {
    const target = startPrices(items, bills, pricePrompt(text))
    expect(priceRows(bills, target)).toEqual([])
  }
  expect(priceReport([], 'ingredient')).toBeUndefined()
})

test('reject bad dates, reversed ranges and combined instructions', () => {
  for (const extra of ['between 2026-02-30 and 2026-03-31', 'between 2026-02-02 and 2026-01-01',
    'between May and June', 'and pay City Mill', '; issue stock']) {
    expect(pricePrompt('Show prices for Wheat flour ' + extra)).toBeUndefined()
  }
})

test('calendar spacing and nearest day inspection work for flat or single point graphs', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-11'].map(day => ({ day, rate: 4000 }))
  const { points } = pricePlot(days)
  expect(points.map(p => p.x)).toEqual([0, 10, 100])
  expect(points.every(p => p.y === 50)).toBe(true)
  expect(nearestDay(points, 45)).toBe(1)
  expect(nearestDay(points, 100)).toBe(2)
  expect(pricePlot(days.slice(0, 1)).points).toEqual([{ x: 50, y: 50 }])
})

test('a price query is a local read and honours the inventory permission', () => {
  const text = 'Show price history for Wheat flour from City Mill'
  const operation = localOperation(text)
  expect(operation).toMatchObject({ id: 'prices', task: 'inventory', policy: 'read', access: 'production' })
  expect(permits('chef', operation!)).toBe(true)
  expect(permits('cashier', operation!)).toBe(false)
  expect(localOnly(text + ' and post a payment')).toBe(true)
})

test('keep subgram invoices and aggregate split lots and invoices once in the price history', () => {
  const first = line(flour, 0.25, 25, 'A')
  const second = line(flour, 0.375, 75, 'B')
  const invoices: MaterialBill[] = [
    { ...bill('2026-01-01', 'A', 'Mill', first, second), matched: true },
    { ...bill('2026-01-01', 'B', 'Mill', { ...second, amount: 50 }), matched: true },
  ]
  const split = priceRows(invoices, filter)
  expect(split).toHaveLength(2)
  expect(rateOf(split.find(row => row.number === 'A')!, 'ingredient')).toBe(160000)
  expect(priceReport(split, 'ingredient')).toMatchObject({ days: [{ day: '2026-01-01', rate: 150000 }], average: 150000 })
})
