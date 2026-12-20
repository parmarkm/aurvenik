import { randomUUID } from 'node:crypto'
import { test, expect } from 'vitest'
import { type TaxBook, type TaxDocument, documentSchema } from '../../../shared/tax'
import { startDraft, input } from './draft'

const origin = randomUUID(), destination = randomUUID(), companyId = randomUUID()
const site = { companyId, createdAt: '2026-01-01', location: 'Practice' }
const book: TaxBook = {
  company: null, brand: null, registrations: [], checks: [], revision: 0, rules: [],
  sites: [
    { ...site, code: 'BAK', stateCode: '27', id: origin, activities: ['bakery'] },
    { ...site, code: 'CAF', stateCode: '29', id: destination, activities: ['cafe'] },
  ],
}
const sale: TaxDocument = {
  flow: 'sale', siteId: origin, reference: 'P-01', date: '2026-05-02', activity: 'bakery', buyer: 'registered',
  recipientState: '29', supplierState: '27', shipFrom: '27', valuation: '', destinationId: '', counterparty: '',
  roundRupee: true, lines: [
    { item: 'Bread', amount: 115, discount: 12, place: 'delivery', placeState: '29', supply: 'goods', inclusive: false },
    { item: 'Coffee', amount: 15010, discount: 0, place: 'performance', placeState: '27', supply: 'restaurant', inclusive: true },
  ],
}

test('GST-007 editing a check preserves paise, discounts, service and goods facts', () => {
  const draft = startDraft(sale)
  expect(input(book, draft)).toEqual(sale)
  expect(input(book, draft)).toEqual(sale)
  draft.buyer = 'no-address'
  expect(input(book, draft).recipientState).toBe('')
  draft.lines[1].amount = '0.001'
  expect(() => input(book, draft)).toThrow(/amount on line 2/)
})

test('GST-007 a cart request supplies amounts without inventing a classification or place', () => {
  const cart = [{ item: 'Bread', amount: 115, inclusive: true }]
  const draft = startDraft({ ...sale, lines: cart })
  expect(draft.lines[0]).toMatchObject({ amount: '1.15', pricing: 'inclusive', place: '', supply: '' })
  expect(documentSchema.safeParse(input(book, draft)).success).toBe(false)
  draft.lines[0].amount = '50'
  expect(cart[0].amount).toBe(115)
})

test('GST-005 purchase requires explicit supplier amounts and keeps them separate from a sale', () => {
  const draft = startDraft({ ...sale, flow: 'purchase', lines: [sale.lines[0]] })
  const actual = { cgst: 1, sgst: 2, igst: 0, utgst: 0, cess: 0 }
  expect(() => input(book, draft)).toThrow(/CGST on line 1/)
  draft.lines[0].actual = { cgst: '0.01', sgst: '0.02', igst: '0', utgst: '0', cess: '0' }
  expect(input(book, draft)).toMatchObject({ recipientState: '27', lines: [{ actual }] })
  draft.flow = 'sale'
  expect(input(book, draft).lines[0]).not.toHaveProperty('actual')
})

test('GST-005 transfer uses both site locations and only an exclusive transfer value', () => {
  const draft = startDraft({ ...sale, flow: 'transfer', destinationId: destination, lines: [{ item: 'Loaf', amount: 0 }] })
  expect(input(book, draft)).toMatchObject({
    recipientState: '29', shipFrom: '27', supplierState: '27',
    lines: [{ amount: 0, inclusive: false, discount: 0, placeState: '29', place: 'delivery', supply: 'goods' }],
  })
})
