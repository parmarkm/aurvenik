import { expect, test } from 'vitest'
import { reviewMatch } from './match'
import type { SupplyBook, SupplyDelivery, SupplyEntry, SupplyInvoice, SupplySpec } from './types'

const siteId = 'bakery'
const supplier = 'City Mill'
const code = 'ING-0001'
const event = { actor: 'baker', siteId, at: '2026-12-18T15:00:00Z', revision: 0 }
const shipment: SupplyDelivery = {
  action: 'delivery', code, supplier, date: '2026-12-18', reference: 'D-1', lot: 'A',
  expiry: '2026-12-25', accepted: 10_000_000, damaged: 250_000, reason: 'Spoilage', orderId: 'po',
}
const delivery: SupplyEntry = { ...event, operationId: 'd1', change: shipment, kind: 'ingredient' }
const lot = { siteId, code, receiptId: 'd1', remaining: 0, available: 0, expired: true, unbilled: 10_000_000 }
const po = { operationId: 'po', createdAt: event.at, number: 1, actor: event.actor, supplier }
const book: SupplyBook = {
  sites: [], entries: [delivery], lots: [lot], bills: [],
  items: [{ name: 'Flour', kind: 'ingredient', category: 'Grains', code, source: 'starter', hsn: '1101' }],
  procurement: [{ ...po, action: 'order', lines: [{ code, quantity: 10000, amount: 20001, tax: 1001 }] }],
}
const line = {
  receiptId: 'd1', quantity: 6_000_000, base: 12011, discount: 30, freight: 20,
  cgst: 300, sgst: 300, igst: 0, cess: 1,
}
const input: SupplyInvoice = {
  action: 'invoice', supplier: 'CITY   MILL', invoiceDate: '2026-12-18', invoiceNumber: 'FM-1', lines: [line],
}
const spec: SupplySpec = {
  action: 'spec', code, effective: '2026-12-01', grade: 'A', condition: 'Dry',
  recoveryBps: 10000, allowanceBps: 0, pack: 1000, reserve: 0, packPrice: 101, taxBps: 500, hsn: '110100',
}

test('PUR-03 matches billable deliveries even after consumption, conserving each PO paisa across 6 kg + 4 kg', () => {
  const first = reviewMatch(book, siteId, input)
  expect(first).toMatchObject({ differences: [], orderId: 'po', lines: [
    { quantity: 6000, amount: 12001, tax: 601, receiptId: 'd1', lot: 'A', hsn: '1101', expiry: shipment.expiry },
  ] })
  const bill = {
    ...input, ...first, operationId: 'b1', receivedAt: event.at, receivedBy: event.actor, siteId,
    subtotal: 12001, tax: 601, total: 12602, matched: true as const,
  }
  const partial = { ...book, lots: [{ ...lot, unbilled: 4_000_000 }], bills: [bill] }
  const next = { ...input, invoiceNumber: 'FM-2', lines: [
    { ...line, quantity: 4_000_000, base: 8010, cgst: 200, sgst: 200, cess: 0 },
  ] }
  expect(reviewMatch(partial, siteId, next).differences).toEqual([])
  expect(() => reviewMatch(partial, siteId, { ...input, invoiceNumber: 'fm - 1' })).toThrow(/already/)
  expect(() => reviewMatch({ ...partial, lots: [{ ...lot, unbilled: 0 }] }, siteId, next)).toThrow(/unbilled/)
})

test('PUR-03 rejects supplier, GSTIN, delivery, site, lot and acceptance mismatches', () => {
  const profile = { ...po, action: 'supplier' as const, active: true, gstin: '01AAAAAAAAAAAAA' }
  const check = (change: Partial<SupplyInvoice>, data = book) => () => reviewMatch(data, siteId, { ...input, ...change })
  expect(check({ supplier: 'Other' })).toThrow(/supplier/)
  expect(check({}, { ...book, procurement: [{ ...profile, active: false }] })).toThrow(/inactive/)
  expect(check({ gstin: '02BBBBBBBBBBBBB' }, { ...book, procurement: [profile] })).toThrow(/GSTIN/)
  expect(check({ lines: [line, line] })).toThrow(/only once/)
  expect(check({ lines: [{ ...line, quantity: 10_000_001 }] })).toThrow(/unbilled/)
  expect(check({}, { ...book, lots: [{ ...lot, code: 'OTHER' }] })).toThrow(/lot/)
  expect(check({}, { ...book, entries: [] })).toThrow(/lot/)
  expect(() => reviewMatch(book, 'cafe', input)).toThrow(/site/)
})

test('PUR-04 aggregates lots for one PO and disallows mixed authority', () => {
  const extra = { ...delivery, operationId: 'd2', change: { ...shipment, lot: 'B' } }
  const two = { ...book, entries: [delivery, extra], lots: [lot, { ...lot, receiptId: 'd2' }] }
  const second = { ...line, receiptId: 'd2', quantity: 4_000_000, base: 8010, cgst: 200, sgst: 200, cess: 0 }
  const draft = { ...input, lines: [line, second] }
  expect(reviewMatch(two, siteId, draft).differences).toEqual([])
  const over = { ...input, lines: [line, { ...second, quantity: 4_000_001 }] }
  expect(() => reviewMatch(two, siteId, over)).toThrow(/remaining/)
  const unordered = { ...extra, change: { ...extra.change, orderId: undefined } }
  expect(() => reviewMatch({ ...two, entries: [delivery, unordered] }, siteId, draft)).toThrow(/one PO/)
})

test('PUR-04 uses the pinned purchase defaults, exact half-grams, net price and actual tax components', () => {
  const entries = [
    { ...event, operationId: 'v1', change: spec },
    { ...delivery, specId: 'v1', change: { ...shipment, orderId: undefined } },
    { ...event, operationId: 'v2', change: { ...spec, packPrice: 201, hsn: '110101' } },
  ]
  const invoice = { ...input, lines: [{ ...line, quantity: 500, base: 62, cgst: 1, sgst: 1, cess: 0 }] }
  const review = reviewMatch({ ...book, entries }, siteId, invoice)
  expect(review.lines[0]).toMatchObject({ quantity: 0.5, amount: 52, tax: 2, hsn: '110100' })
  expect(review.differences).toEqual([
    'ING-0001 lot A net expected ₹0.51, invoiced ₹0.52.',
    'ING-0001 lot A tax expected ₹0.03, invoiced ₹0.02.',
  ])
  expect(lot.unbilled).toBe(10_000_000)
})
