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
const menu: MenuData = { revision: 7, products: [
  product,
  { ...product, id: 'hidden', barcode: '888999', active: false },
  { ...product, id: 'invalid', barcode: undefined },
  { ...product, id: 'coffee', barcode: '112233', stockMode: 'made-to-order' },
  { ...product, id: 'loaf', barcode: '123456', stockMode: 'batch' },
] }
const basis = { menu, today: '2026-12-16' }
const details = { lot: 'A42', manufactured: '2026-11-30', expiry: basis.today }
const draft = { barcode: '00123456', quantity: '6', ...details }

test('purchased and made-to-order items stay outside the batch planner even with a saved recipe', () => {
  const recipes = menu.products.map(({ id }) => ({ productId: id, revision: 1, ingredients: [] }))
  expect(available({ ...basis, recipes }).map(item => item.id)).toEqual(['loaf'])
  expect(purchasedItems(menu)).toEqual([product])
})

test('typed barcode and local prompt produce identical reviews and still require the pack details', () => {
  const id = randomUUID()
  const suggestion = purchaseDraft(purchasePrompt('Receive 6 of barcode 00123456')!)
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

test.each([
  { barcode: '888999' }, { barcode: '112233' }, { barcode: '123456' }, { barcode: '919191' },
  { lot: '  ' }, { lot: 'x'.repeat(65) }, { manufactured: '2026-12-17' }, { manufactured: '2026-11-31' },
  { expiry: '2026-12-15' }, { quantity: '1.5' }, { quantity: '1e1' }, { quantity: '0' }, { quantity: '1000' },
])('cannot review invalid or ineligible purchase details %j', changes => {
  expect(() => reviewPurchase(basis, { ...draft, ...changes }, randomUUID())).toThrow()
})
