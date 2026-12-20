import { expect, test } from 'vitest'
import type { SupplyBook, SupplyDelivery, SupplyEntry } from '../../../shared/supply'
import type { SupplyIntent } from '../../../shared/supplyPrompt'
import { readChange } from './readChange'

const code = 'ING-0001'
const item = { code, kind: 'ingredient' as const, name: 'Flour', category: 'Dry', source: 'starter' as const }
const siteId = crypto.randomUUID()
const receiptId = crypto.randomUUID()
const issueId = crypto.randomUUID()
const date = '2026-12-18'
const supplier = 'Mill'
const trial = 'Run-1'
const reason = 'Recipe trial'
const envelope = { siteId, revision: 1, actor: 'chef', at: date + 'T08:00:00Z' }
const delivery = { code, supplier, date, reference: 'D1', lot: 'A' }
const change: SupplyDelivery = { ...delivery, action: 'delivery', accepted: 1000, damaged: 0 }
const entry: SupplyEntry = { ...envelope, operationId: receiptId, change }
const issue: SupplyEntry = {
  ...envelope, operationId: issueId, change: { action: 'issue', receiptId, trial, reason, quantity: 500 },
}
const lot = { siteId, receiptId, code, remaining: 500, available: 500, expired: false, unbilled: 1000 }
const book: SupplyBook = {
  sites: [], entries: [entry, issue], procurement: [], bills: [], lots: [lot],
  items: [item, { ...item, kind: 'packaging', code: 'PKG-0001', name: 'Box' }],
}

function fields(values: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.append(key, value)
  return data
}

function review(action: SupplyIntent['action'], values: Record<string, string>) {
  return readChange({ book, siteId, intent: { action } }, fields(values))
}

test('a purchase specification preserves pack precision, recovery, reserve and paise', () => {
  const spec = {
    code, effective: date, grade: 'A', condition: 'Dry', pack: '1.5 kg', reserve: '200 mg',
    packPrice: '50.05', allowanceBps: '1.25', recoveryBps: '99.5',
  }
  expect(review('spec', spec)).toMatchObject({
    pack: 1500000, reserve: 200, packPrice: 5005, allowanceBps: 125, recoveryBps: 9950,
  })
  expect(() => review('spec', { ...spec, packPrice: '5.005' })).toThrow(/two decimal/)
})

test('reviewed delivery requires a damage reason and preserves whole packaging units', () => {
  const values = { ...delivery, accepted: '1 g', damaged: '0' }
  expect(review('delivery', values)).toMatchObject(change)
  expect(() => review('delivery', { ...values, damaged: '2 mg' })).toThrow(/damaged/)
  expect(() => review('delivery', { ...values, accepted: '0.1 mg' })).toThrow(/milligram/)
  expect(() => review('delivery', { ...values, code: 'PKG-0001', accepted: '1.5' })).toThrow(/whole/)
})

test('invoice matches unbilled quantity even after issue and checks all tax components in paise', () => {
  const values = {
    receiptId, invoiceDate: date, invoiceNumber: 'I-1', supplier, quantity: '1 g',
    base: '12.50', discount: '2.50', freight: '0', cgst: '0.25', sgst: '0.25', igst: '0', cess: '0',
  }
  expect(review('invoice', values)).toMatchObject({ lines: [{ quantity: 1000, cgst: 25, sgst: 25, base: 1250 }] })
  expect(() => review('invoice', { ...values, quantity: '1001 mg' })).toThrow(/unbilled/)
  expect(() => review('invoice', { ...values, igst: '0.5' })).toThrow(/integrated/)
})

test('issues and returns cannot exceed their own lot, site or issue, and physical returns require a safety check', () => {
  const values = { trial, reason, receiptId, quantity: '0.5 g' }
  expect(review('issue', values)).toEqual(issue.change)
  expect(() => review('issue', { ...values, quantity: '501 mg' })).toThrow(/available/)
  expect(() => readChange({ book, siteId: crypto.randomUUID(), intent: { action: 'issue' } }, fields(values))).toThrow(/site/)
  const close = { issueId, returned: '0.25 g', discarded: '150 mg', reason }
  expect(() => review('reconcile', close)).toThrow(/safe/)
  expect(review('reconcile', { ...close, safe: 'on' })).toMatchObject({ returned: 250, discarded: 150 })
  expect(() => review('reconcile', { ...close, discarded: '251 mg' })).toThrow(/issued/)
})
