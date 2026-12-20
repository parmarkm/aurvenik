import { expect, test } from 'vitest'
import type { SupplyBook, SupplyEntry } from '../../shared/supply'
import { matches, siteView } from './model'

const code = 'ING-0001'
const common = { actor: 'owner', siteId: 'bakery', at: '2026-12-20T10:00:00Z', revision: 1 }
const evidence = { name: 'Proof.pdf', type: 'application/pdf', digest: 'example' }
const delivery: SupplyEntry = {
  ...common, operationId: 'A', evidence,
  change: { action: 'delivery', code, supplier: 'Mill', reference: 'DN-1', lot: 'P1',
    date: '2026-12-20', accepted: 1000, damaged: 0 },
}
const elsewhere = { ...delivery, siteId: 'cafe', operationId: 'B' }
const invoice: SupplyEntry = {
  ...common, operationId: 'C', evidence, revision: 2,
  change: { action: 'invoice', invoiceNumber: 'DN-1', invoiceDate: '2026-12-20', supplier: 'Mill',
    lines: [{ receiptId: 'A', quantity: 1000, base: 200, cgst: 0, sgst: 0, igst: 0, freight: 0, discount: 0, cess: 0 }] },
}
const issue: SupplyEntry = {
  ...common, operationId: 'D', revision: 3,
  change: { action: 'issue', receiptId: 'A', trial: 'Test', reason: 'Blend', quantity: 500 },
}
const close: SupplyEntry = {
  ...common, operationId: 'E', revision: 4,
  change: { action: 'reconcile', issueId: 'D', returned: 0, discarded: 0, safe: false, cancelled: false, reason: 'Used' },
}
const book: SupplyBook = {
  sites: [], bills: [], procurement: [],
  items: [{ code, name: 'Flour', kind: 'ingredient', category: 'Grains', source: 'starter' }],
  entries: [delivery, elsewhere, invoice, issue, close],
  lots: [delivery, elsewhere].map(row => ({
    siteId: row.siteId, receiptId: row.operationId, code, remaining: 500, available: 500, expired: false, unbilled: 0,
  })),
}

test('PUR-05,07 the material filter follows the trial back to the selected site lot', () => {
  const view = siteView(book, 'bakery')
  expect(view.lots.map(row => row.receiptId)).toEqual(['A'])
  expect(view.delivery('B')).toBeUndefined()
  expect(view.quantity(code, 500)).toBe('500 mg')
  const result = view.entries.filter(row => matches(view, row, { action: 'stock', code }))
  expect(result).toEqual([delivery, invoice, issue, close])
  expect(matches(view, close, { action: 'stock', code: 'ING-00010' })).toBe(false)
})

test('PUR-04,08 evidence separates locations and matching delivery and invoice references', () => {
  const view = siteView(book, 'bakery')
  const files = (criteria: { reference?: string; invoiceNumber?: string }) =>
    book.entries.filter(row => matches(view, row, { action: 'file', ...criteria }))
  expect(files({})).toEqual([delivery, invoice])
  expect(files({ reference: 'dn-1' })).toEqual([delivery])
  expect(files({ invoiceNumber: 'dn-1' })).toEqual([invoice])
  expect(files({ reference: 'dn' })).toEqual([])
})
