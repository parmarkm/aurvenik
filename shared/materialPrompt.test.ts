import { expect, test } from 'vitest'
import { materialPrompt } from './materialPrompt'
import { materialReceiptPrompt } from './materials'
import { localOnly, localOperation, permits } from './operations'

test.each([
  ['Issue 50 g of Wheat flour because test bake', 'review'],
  ['Show material catalogue', 'read'], ['Trace material ING-0001', 'read'], ['Show stock of Wheat flour', 'read'],
  ['Show expired materials', 'read'], ['Show low stock materials', 'read'], ['Show purchase bills', 'read'],
  ['Edit material PKG-0001', 'review'], ['Add ingredient Malted flour', 'review'], ['Add packaging Pastry sleeve', 'review'],
  ['New purchase bill from City Mill invoice CM-01', 'review'], ['Print purchase bill CM-01', 'manual'],
])('local request %s opens the production workflow and respects roles', (text, policy) => {
  const command = localOperation(text)
  expect(command).toMatchObject({ task: 'inventory', access: 'production', policy })
  expect(permits('chef', command!)).toBe(true)
  expect(permits('cashier', command!)).toBe(false)
})

test('a supplier request prepares a form and a conflicting request stays local', () => {
  expect(materialPrompt('Show ingredients')).toEqual({ action: 'catalog', kind: 'ingredient' })
  expect(materialPrompt('Show expired packaging')).toEqual({ action: 'expired', kind: 'packaging' })
  expect(materialPrompt('New purchase bill from City Mill invoice CM-01')).toEqual({
    action: 'bills', target: { action: 'new', invoiceNumber: 'CM-01', supplier: 'City Mill' },
  })
  const invalid = 'Add ingredient Malt and sell bread'
  expect(localOperation(invalid)).toBeUndefined()
  expect(localOnly(invalid)).toBe(true)
  expect(localOperation('Show material history')?.id).toBe('inventory.show')
  expect(localOperation('Show material stock')?.id).toBe('inventory.show')
})

test('weight receipts support exact whole grams and keep packaging separate', () => {
  const text = 'Receive 2.015 kg of ING-0001'
  expect(localOperation(text)).toMatchObject({ task: 'materials', policy: 'review' })
  expect(materialReceiptPrompt(text)).toEqual({ name: 'ING-0001', kind: 'ingredient', quantity: 2015 })
  expect(materialReceiptPrompt('Receive 0.001 kg of Salt')?.quantity).toBe(1)
  for (const weight of ['0.1 g', '2.5 units', '0 kg', '0.0001 kg', '1 litre']) {
    expect(materialReceiptPrompt('Receive ' + weight + ' of stock')).toBeUndefined()
  }
})

test.each([
  ['Record payment for purchase bill CM-01', 'payment', 'admin'],
  ['Record credit note for purchase bill CM-01', 'credit', 'admin'],
  ['Return stock for purchase bill CM-01', 'return', 'reviewStock'],
])('%s only opens a permitted bill for review', (text, action, access) => {
  expect(materialPrompt(text)).toMatchObject({ action: 'bills', target: { action, invoiceNumber: 'CM-01' } })
  const command = localOperation(text)!
  expect(command).toMatchObject({ task: 'inventory', policy: 'review', access })
  expect(permits('admin', command)).toBe(true)
  expect(permits('executive-chef', command)).toBe(action === 'return')
  expect(permits('chef', command)).toBe(false)
  expect(localOnly(text)).toBe(true)
})

test('balances stay local and ambiguous payment instructions cannot post', () => {
  expect(localOperation('Show supplier balances')).toMatchObject({ task: 'inventory', policy: 'read', access: 'production' })
  const ambiguous = 'Record payment for purchase bill CM-01 and return stock'
  expect(localOnly(ambiguous)).toBe(true)
  expect(materialPrompt(ambiguous)).toBeUndefined()
})
