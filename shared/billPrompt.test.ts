import { expect, test } from 'vitest'
import { materialPrompt } from './materialPrompt'
import { invoiceDocument } from './billPrompt'
import type { MaterialItem } from './materialCatalog'
import { invoiceDraft } from '../web/materials/bills/orderMatch'
import { review } from '../web/materials/bills/billDraft'

const items: MaterialItem[] = [
  { name: 'Wheat flour', kind: 'ingredient', category: 'Flour', code: 'ING-0001', source: 'starter' },
  { name: 'Bread bag', kind: 'packaging', category: 'Bags', code: 'PKG-0001', source: 'starter' },
]
const prompt = 'Record supplier invoice from Grain Mill number CM-01 dated 2026-12-18 for '
const wheat = '2 kg of Wheat flour at ₹60/kg plus ₹5 tax lot A1 expiry 2026-12-31'

test('a two-line prompt and the manual invoice review agree on lot, dates, quantities and paise', () => {
  const action = materialPrompt(prompt + wheat + ', 10 units of Bread bag at ₹3/unit')
  if (action?.action !== 'bills') throw Error('Invoice draft missing')
  expect(invoiceDocument(action.target, [])).toBeUndefined()
  const document = invoiceDocument(action.target, items)
  const draft = invoiceDraft({ ...action.target, document }, { records: [], bills: [] })
  const operationId = crypto.randomUUID()
  expect(review(draft, items, operationId)).toEqual({
    operationId, supplier: 'Grain Mill', invoiceNumber: 'CM-01', invoiceDate: '2026-12-18',
    lines: [
      { code: 'ING-0001', quantity: 2000, amount: 12000, tax: 500, lot: 'A1', expiry: '2026-12-31' },
      { code: 'PKG-0001', quantity: 10, amount: 3000, tax: 0 },
    ],
  })
})

test('duplicate lot, invalid date, invalid amount and chained commands never supply a write', () => {
  const duplicate = materialPrompt(prompt + wheat + ', ' + wheat)
  if (duplicate?.action !== 'bills') throw Error('Invoice draft missing')
  expect(invoiceDocument(duplicate.target, items)).toBeUndefined()
  expect(materialPrompt(prompt + wheat.replace('12-31', '02-31'))).toBeUndefined()
  expect(materialPrompt('Record payment for purchase bill CM-01 amount ₹2.001 on 2026-12-18 reference REF')).toBeUndefined()
  expect(materialPrompt(prompt + wheat + ' and pay supplier')).toBeUndefined()
})

test('credit notes and stock returns carry the reason and reference to the correct review', () => {
  const details = ' on 2026-12-18 reference RET-1 because damaged'
  const target = ' for purchase bill CM-01 from Grain Mill '
  const credit = materialPrompt('Record credit note' + target + 'amount ₹2.01' + details)
  const returned = materialPrompt('Return stock' + target + 'lot A1 quantity 200' + details)
  expect(credit).toMatchObject({ target: { settlement: { amount: '2.01', reason: 'damaged' } } })
  expect(returned).toMatchObject({ target: { supplier: 'Grain Mill', invoiceNumber: 'CM-01',
    settlement: { reference: 'RET-1', reason: 'damaged', lot: 'A1', quantity: '200' } } })
})
