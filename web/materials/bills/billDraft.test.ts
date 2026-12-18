import { expect, test } from 'vitest'
import { billTotals, type MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { blankLine, rate, restoredDraft, review, scaled, selected, startDraft } from './billDraft'
import { searchBills, selectBill } from './billSearch'

const items: MaterialItem[] = [
  { code: 'ING-73', name: 'Coffee beans', category: 'Coffee', kind: 'ingredient', source: 'starter' },
  { code: 'PKG-10', name: 'Bread bag', category: 'Bags', kind: 'packaging', source: 'custom', gtin: '12345670' },
]
const supplier = 'Morning Mill'
const invoiceNumber = 'MM/0009'
const operationId = crypto.randomUUID()
const draft = startDraft('2026-12-16', { action: 'new', item: 'Coffee beans', supplier, invoiceNumber })
const beans = { ...draft.lines[0], quantity: '2.015', unit: 'kg', amount: '2000.50', tax: '100.01', lot: 'BN70' }
const bags = { ...blankLine('00000012345670'), unit: 'packs', quantity: '2', packSize: '25', amount: '100' }

test('review converts kg and packs to recipe units while preserving the entered invoice to each paisa', () => {
  const input = review({ ...draft, lines: [beans, bags] }, items, operationId)
  if (typeof input === 'string') throw new Error(input)
  expect(input).toEqual({
    operationId, invoiceNumber, supplier, invoiceDate: '2026-12-16',
    lines: [
      { code: 'ING-73', quantity: 2015, amount: 200050, tax: 10001, lot: 'BN70' },
      { code: 'PKG-10', quantity: 50, amount: 10000, tax: 0 },
    ],
  })
  expect(billTotals(input.lines)).toEqual({ subtotal: 210050, tax: 10001, total: 220051 })
  expect(review(restoredDraft(input), items, operationId)).toEqual(input)
  expect(rate(input.lines[1], 'packaging')).toBe('₹2 / unit')
})

test('review refuses approximate matches, duplicate lots, fractional units and invalid money', () => {
  expect(selected(items, 'coffee')).toBeUndefined()
  expect(selected(items, 'ing-73')?.name).toBe('Coffee beans')
  expect(selected([...items, { ...items[1], name: 'Coffee Beans' }], 'coffee beans')).toBeUndefined()
  expect(review({ ...draft, lines: [beans, beans] }, items, operationId)).toMatch(/Combine entries/)
  for (const line of [
    { ...beans, quantity: '0.0001' }, { ...bags, packSize: '3.5' }, { ...beans, amount: '3.456' },
    { ...beans, amount: '-1' }, { ...beans, tax: '-10' }, { ...beans, material: 'coffee' },
    { ...bags, quantity: '1.1' }, { ...beans, quantity: '0' }, { ...beans, expiry: '2030-02-29' },
  ]) expect(review({ ...draft, lines: [line] }, items, operationId)).toMatch(/Line 1/i)
  expect(scaled('0.29', 2)).toBe(29)
  expect(scaled('1e3', 0)).toBeNaN()
})

function bill(name: string): MaterialBill {
  const lines = [{ ...items[0], amount: 200050, tax: 10001, quantity: 2015, receiptId: crypto.randomUUID(), lot: 'BN70' }]
  return {
    supplier: name, invoiceDate: draft.invoiceDate, invoiceNumber, lines, ...billTotals(lines),
    operationId: crypto.randomUUID(), receivedAt: '2026-12-16T12:00:00Z', receivedBy: 'baker',
  }
}

test('register searches material details while a print preview requires an exact unambiguous reference', () => {
  const one = bill(supplier)
  const all = [one, bill('Other Mill')]
  for (const text of ['coffee', 'ing-73', 'Bn70', 'MM / 00']) expect(searchBills(all, text)).toEqual(all)
  expect(searchBills(all, 'morning')).toEqual([one])
  expect(selectBill(all, { action: 'print', invoiceNumber })).toBeUndefined()
  expect(selectBill([one], { action: 'print', search: 'MM/00' })).toBeUndefined()
  expect(selectBill(all, { action: 'print', invoiceNumber, supplier })).toBe(one)
  expect(selectBill([one], { action: 'print', search: 'mm/0009' })).toBe(one)
})
