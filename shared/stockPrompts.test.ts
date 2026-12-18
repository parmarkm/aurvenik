import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { menuStockPrompt } from './menuStockPrompt'
import { localOperation } from './operations'
import { purchasePrompt } from './purchasePrompt'
import { nextBarcode } from './products'

test('supplier receiving is a local review for outlet staff, preserving all digits', () => {
  const text = 'Receive 6 of barcode 00123456'
  expect(purchasePrompt('Receive purchase')).toEqual({})
  expect(purchasePrompt('Receive resale product')).toEqual(purchasePrompt('Receive purchase'))
  expect(purchasePrompt(text)).toEqual({ barcode: '00123456', quantity: 6 })
  expect(localOperation(text)).toEqual({ task: 'batch', id: 'purchase', policy: 'review', access: 'receive' })
  for (const role of ['cashier', 'receiving-helper', 'admin'] as const) {
    expect(checkRoute('', text, role)).toEqual({ destination: 'batch' })
    expect(checkRoute('/order', text, role)).toEqual({ invalid: true })
  }
  expect(() => checkRoute('', text, 'chef')).toThrow(/account/)
})

test('a full product name routes to the same manual review as a scan, including permissions', () => {
  const rule = 'Set stock rule for item Lime Soda to bought for resale'
  const receipt = 'Receive 6 of item Lime Soda'
  expect(menuStockPrompt('Edit item Lime   Soda')).toEqual({ name: 'lime soda' })
  expect(menuStockPrompt(rule)).toEqual({ name: 'lime soda', stockMode: 'purchased' })
  expect(purchasePrompt(receipt)).toEqual({ name: 'lime soda', quantity: 6 })
  expect(localOperation(rule)).toEqual(localOperation(rule.replace('item Lime Soda', 'barcode 00123456')))
  expect(localOperation(receipt)).toEqual(localOperation(receipt.replace('item Lime Soda', 'barcode 00123456')))
  expect(() => checkRoute('', rule, 'cashier')).toThrow(/account/)
  expect(() => checkRoute('', receipt, 'chef')).toThrow(/account/)
})

test.each([
  ['bakery batch', 'batch'], ['bought for resale', 'purchased'], ['made to order', 'made-to-order'],
])('only an admin can propose a %s rule', (label, stockMode) => {
  const text = 'Set stock rule for barcode 00123456 to ' + label
  expect(menuStockPrompt('Edit barcode 00123456')).toEqual({ barcode: '00123456' })
  expect(menuStockPrompt(text)).toEqual({ barcode: '00123456', stockMode })
  expect(localOperation(text)).toMatchObject({ task: 'menu', policy: 'review', access: 'admin' })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'menu' })
  expect(() => checkRoute('', text, 'cashier')).toThrow(/account/)
})

test.each([
  'Receive products and confirm', 'Receive resale product and charge cash',
  'Receive 0 of item Lime Soda', 'Edit item', 'Set stock rule for item Lime Soda to unknown',
  'Receive 0 of barcode 00123456', 'Receive 1 of barcode P000001', 'Receive 1000 of barcode 00123456',
  'Receive 2 of barcode 00123456 and charge cash', 'Receive purchase and confirm',
  'Edit barcode 123', 'Set stock rule for barcode 00123456 to free', 'Edit barcode 00123456 and archive',
])('a partial stock command cannot fall through to model inference · %s', text => {
  expect(localOperation(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('generated suggestions are stable for a revision and skip existing codes', () => {
  const items = [{ barcode: '200000000004' }, { barcode: '200000000005' }]
  expect(nextBarcode(items, 1)).toBe('200000000006')
  expect(nextBarcode(items.toReversed(), 1)).toBe(nextBarcode(items, 1))
})
