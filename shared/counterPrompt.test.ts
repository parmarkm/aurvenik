import { expect, test } from 'vitest'
import { counterPrompt } from './counterPrompt'

test.each([
  ['Show current order', 'current'],
  ['Please open my cart.', 'current'],
  ['Clear current order', 'clear'],
  ['Clear cart', 'clear'],
  ['Show me the current order', 'current'],
  ['Put back', 'return'],
  ['Review cash checkout', 'cash'],
  ['Put back resumed order', 'return'],
  ['Put the order back', 'return'],
])('%s selects only an order review', (request, action) => {
  expect(counterPrompt(request)).toEqual({ task: 'order', action })
})

test('listing holds opens the existing held-order inbox', () => {
  expect(counterPrompt('Show held orders')).toEqual({ task: 'hold', action: 'list' })
})

test('batch codes preserve their exact number and a scan never implies multiple additions', () => {
  expect(counterPrompt('Add barcode P000001')).toEqual({ task: 'order', action: 'scan', batch: 1 })
  expect(counterPrompt('Scan batch p1000000')).toEqual({ task: 'order', action: 'scan', batch: 1_000_000 })
})

test.each([
  'Add barcode P000000', 'Scan P1', 'Scan P0000001', 'Scan P2147483648', 'Scan P000002 and clear cart',
  'Add 2 of barcode P000002', 'Scan P０００００２', 'Add barcode 000002', 'Charge the order', 'Confirm cash',
  'Clear today’s sales', 'Review cash checkout and pay', 'Show the last order', 'Show P000003',
])('rejects ambiguous or unsupported counter shortcut %s', request => {
  expect(counterPrompt(request)).toBeUndefined()
})
