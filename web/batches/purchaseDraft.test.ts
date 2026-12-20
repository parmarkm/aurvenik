import { randomUUID } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { MenuData, MenuProduct } from '../../shared/products'
import { purchasePrompt } from '../../shared/purchasePrompt'
import { available } from './model'
import { purchaseDraft, purchasedItems, reviewPurchase } from './purchaseDraft'
import { PurchaseDetails } from './PurchaseDetails'

const product: MenuProduct = {
  id: 'drink', name: 'Cold drink', category: 'Drinks', price: 9000,
  active: true, stockMode: 'purchased', barcode: '00123456',
}
const berry = { ...product, id: 'berry', name: 'Berry Soda', barcode: undefined }
const lime = { ...product, id: 'lime', name: 'Lime Soda', barcode: undefined }
const menu: MenuData = { revision: 7, products: [
  product, berry, lime,
  { ...product, id: 'hidden', barcode: '888999', active: false },
  { ...product, id: 'coffee', barcode: '112233', stockMode: 'made-to-order' },
  { ...product, id: 'loaf', barcode: '123456', stockMode: 'batch' },
] }
const basis = { menu, today: '2026-12-16' }
const details = { lot: 'A42', manufactured: '2026-11-30', expiry: basis.today }
const draft = { barcode: '00123456', quantity: '6', ...details }

test('a prompt can prepare the same dated receipt without asserting it has been accepted', () => {
  const id = randomUUID()
  const request = 'Receive 6 of barcode 00123456, lot A42, mfg 2026-11-30, exp 2026-12-16'
  const proposed = purchaseDraft(purchasePrompt(request)!, menu)!
  expect(reviewPurchase(basis, proposed, id)).toEqual(reviewPurchase(basis, draft, id))
  expect(() => reviewPurchase({ ...basis, today: '2026-12-17' }, proposed, id)).toThrow(/expired/)
})

test.each([
  'lot ABC', 'lot ABC, mfg 2026-02-29, exp 2026-12-16', 'lot ABC, mfg 2026-01-01, exp 2025-12-31',
  'lot ABC, mfg 2026-11-30, exp 2026-12-16 and confirm', 'lot ABC, mfg 2026-11-30, exp 2026-12-16; sell it',
])('malformed pack details do not become a product name · %s', details => {
  expect(purchasePrompt('Receive 6 of item Lime Soda, ' + details)).toBeUndefined()
})

test('purchased and made-to-order items stay outside the batch planner even with a saved recipe', () => {
  const recipes = menu.products.map(({ id }) => ({ productId: id, revision: 1, ingredients: [] }))
  expect(available({ ...basis, recipes }).map(item => item.id)).toEqual(['loaf'])
  expect(purchasedItems(menu)).toEqual([product, berry, lime])
})

test('typed barcode and local prompt produce identical reviews and still require the pack details', () => {
  const id = randomUUID()
  const suggestion = purchaseDraft(purchasePrompt('Receive 6 of barcode 00123456')!, menu)!
  expect(() => reviewPurchase(basis, suggestion, id)).toThrow('lot')
  const review = reviewPurchase(basis, { ...suggestion, ...details }, id)
  expect(review).toEqual(reviewPurchase(basis, draft, id))
  expect(review.input).toEqual({ operationId: id, productId: product.id, quantity: 6, menuRevision: 7, ...details })
  const markup = renderToStaticMarkup(createElement(PurchaseDetails, review))
  expect(markup).toContain('A42')
  expect(markup).toContain('00123456')
  expect(markup).toContain('16 Dec 2026')
  expect(markup).not.toContain('Recipe')
})

test('named and selected uncoded products resolve by ID, never by an empty scan', () => {
  const id = randomUUID()
  const blank = { ...draft, barcode: '' }
  expect(() => reviewPurchase(basis, blank, id)).toThrow('Choose a resale product')
  expect(() => reviewPurchase(basis, { ...draft, productId: lime.id }, id)).toThrow('Choose a resale product')
  const suggestion = purchaseDraft(purchasePrompt('Receive 6 of item LIME   Soda')!, menu)!
  const review = reviewPurchase(basis, { ...suggestion, ...details }, id)
  expect(review).toEqual(reviewPurchase(basis, { ...blank, productId: lime.id }, id))
  expect(review.input.productId).toBe(lime.id)
  expect(reviewPurchase(basis, { ...blank, productId: berry.id }, id).input.productId).toBe(berry.id)
  const markup = renderToStaticMarkup(createElement(PurchaseDetails, review))
  expect(markup).toContain(lime.name)
  expect(markup).not.toContain('Product barcode')
})

test('the purchase prompt requires exactly one eligible name', () => {
  const prompt = purchasePrompt('Receive 6 of item Lime Soda')!
  expect(purchaseDraft({ ...prompt, name: 'Soda' }, menu)).toBeUndefined()
  expect(purchaseDraft(prompt, { ...menu, products: [{ ...lime, active: false }] })).toBeUndefined()
  expect(purchaseDraft(prompt, { ...menu, products: [lime, { ...berry, name: 'LIME SODA' }] })).toBeUndefined()
  expect(purchaseDraft({ name: product.name }, menu)?.barcode).toBe(product.barcode)
})

test.each([
  { barcode: '888999' }, { barcode: '112233' }, { barcode: '123456' }, { barcode: '919191' },
  { lot: '  ' }, { lot: 'x'.repeat(65) }, { manufactured: '2026-12-17' }, { manufactured: '2026-11-31' },
  { expiry: '2026-12-15' }, { quantity: '1.5' }, { quantity: '1e1' }, { quantity: '0' }, { quantity: '1000' },
])('cannot review invalid or ineligible purchase details %j', changes => {
  expect(() => reviewPurchase(basis, { ...draft, ...changes }, randomUUID())).toThrow()
})
