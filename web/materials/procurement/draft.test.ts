import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { ProcurementEntry, ProcurementRecord } from '../../../shared/procurement'
import { blankLine } from '../bills/billDraft'
import { review, sourceDraft, start } from './draft'
import { shortfalls } from './lowStock'
import { activeSupplier, currentStatus, quoteComparison, type Data } from './model'

const today = '2026-12-18'
const wheat: MaterialItem = {
  name: 'Wheat flour', kind: 'ingredient', code: 'ING-1', source: 'starter', category: 'Flour', reorderLevel: 5000,
}
const box: MaterialItem = {
  name: 'Cake box', kind: 'packaging', code: 'PKG-1', source: 'starter', category: 'Boxes', reorderLevel: 12,
}
const recorded = { createdAt: today, actor: 'owner', operationId: randomUUID() }
const vendor: ProcurementEntry<'supplier'> = {
  ...recorded, action: 'supplier', active: true, supplier: 'Flour Mill', number: 1,
}
const indent: ProcurementEntry<'indent'> = {
  ...recorded, number: 2, action: 'indent', operationId: randomUUID(), neededBy: '2026-12-20',
  lines: [{ code: wheat.code, quantity: 2500 }, { code: box.code, quantity: 12 }],
}
const quote: ProcurementEntry<'quote'> = {
  ...recorded, operationId: randomUUID(), supplier: vendor.supplier, action: 'quote', reference: 'Q7',
  date: today, validUntil: today, indentId: indent.operationId, number: 3,
  lines: indent.lines.map(line => ({ ...line, amount: 4315, tax: 212 })),
}
function fixture(...other: ProcurementRecord[]): Data {
  return {
    records: [vendor, indent, quote, ...other],
    book: {
      items: [wheat, box], settlements: [], bills: [],
      view: { revision: '1', balances: [], movements: [], reviews: [] },
    },
  }
}

test('manual and prompted indents produce identical commands and quantities before save', () => {
  const data = fixture()
  const seed = { action: 'indent' as const, neededBy: indent.neededBy }
  const prompt = start({ ...seed, lines: indent.lines }, data, today)
  const manual = start(seed, data, today)
  manual.lines = [
    { ...blankLine('Wheat flour'), quantity: '2.5', unit: 'kg' },
    { ...blankLine('PKG-1'), quantity: '12' },
  ]
  const input = review(manual, data, indent.operationId, today)
  expect(input).toEqual({ ...seed, operationId: indent.operationId, lines: indent.lines })
  expect(review(prompt, data, indent.operationId, today)).toEqual(input)
  manual.lines[1].quantity = '1.5'
  expect(review(manual, data, indent.operationId, today)).toMatch(/whole grams or units/)
  manual.lines[1] = manual.lines[0]
  expect(review(manual, data, indent.operationId, today)).toMatch(/one line per material/)
})

test('a chosen quote carries quantities, prices, tax and required date to a reviewable PO', () => {
  const data = fixture()
  const op = randomUUID()
  const source = sourceDraft('order', quote, today, data)
  const draft = start(source, data, today)
  expect(draft.locked).toBe(true)
  expect(review(draft, data, op, today)).toEqual({ ...source, operationId: op, lines: quote.lines })
  expect(review(draft, data, op, '2026-12-19')).toMatch(/expired/)
  draft.lines[0].amount = '43.14'
  expect(review(draft, data, op, today)).toMatch(/Match each/)
  expect(review(draft, fixture({ ...vendor, active: false, number: 6 }), op, today)).toMatch(/active supplier/)
})

test('quotation comparison ranks only valid offers by tax-inclusive amount, excluding expired offers', () => {
  const cheap = { ...quote, operationId: randomUUID(), number: 4, lines: quote.lines.map(line => ({ ...line, tax: 0 })) }
  const old = { ...cheap, operationId: randomUUID(), number: 5, validUntil: '2026-12-17', date: '2026-12-01' }
  const data = fixture(cheap, old)
  const prices = quoteComparison(data, indent.operationId, today)
  expect(prices.map(row => [row.doc.number, row.total, row.lowest])).toEqual([
    [4, 8630, true], [3, 9054, false], [5, 8630, false],
  ])
  expect(currentStatus(data, old, today)).toBe('expired')
  expect(activeSupplier(data.records, ' Flour MILL ')).toEqual(vendor)
})

test('low stock suggestions deduct open requests and only outstanding PO quantities once', () => {
  const data = fixture()
  expect(shortfalls(data)).toEqual([{ code: wheat.code, quantity: 2500 }])
  const order: ProcurementEntry<'order'> = {
    ...recorded, operationId: randomUUID(), action: 'order', supplier: vendor.supplier, number: 5,
    quoteId: quote.operationId, indentId: indent.operationId, lines: quote.lines,
  }
  data.records.push(order)
  expect(shortfalls(data)).toEqual([{ code: wheat.code, quantity: 2500 }])
  data.book.bills.push({
    operationId: randomUUID(), orderId: order.operationId, invoiceDate: today, supplier: vendor.supplier, invoiceNumber: 'M1',
    total: 2000, subtotal: 2000, tax: 0, receivedAt: today, receivedBy: 'owner',
    lines: [{ ...wheat, quantity: 1000, amount: 2000, tax: 0, receiptId: randomUUID() }],
  })
  data.book.view.balances.push({
    ...wheat, key: wheat.name, received: 1000, used: 100, pending: 0, adjusted: 0, disposed: 0, available: 900, onHand: 900,
  })
  expect(shortfalls(data)).toEqual([{ code: wheat.code, quantity: 2600 }])
  data.records.push({ ...recorded, number: 6, action: 'close', targetId: order.operationId, reason: 'Supplier delay' })
  expect(shortfalls(data)).toEqual([{ code: wheat.code, quantity: 4100 }, { code: box.code, quantity: 12 }])
})
