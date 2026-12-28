import { expect, test } from 'vitest'
import { closingPrompt, shortageReportPrompt } from './closingPrompt'

test.each([
  ["Reconcile today's collections", { action: 'current' }],
  ['Reconcile today’s collections?', { action: 'current' }],
  ['Open night close', { action: 'current' }], ['Start the night close.', { action: 'current' }],
  ['Show previous night close', { action: 'previous' }], ['Refresh night close', { action: 'refresh' }],
  ['Recount night close', { action: 'refresh' }], ['Recount the night close.', { action: 'refresh' }],
  ['Show stock shortages', { action: 'shortages' }],
  ['Mark shortage #1 as found', { action: 'shortage', number: 1, decision: 'found' }],
  ['Mark 2 units of shortage #4 as found because Shelf check', {
    action: 'shortage', number: 4, decision: 'found', foundQuantity: 2, reason: 'Shelf check',
  }],
  ['Confirm shortage #1 as missing because Second count', {
    action: 'shortage', number: 1, decision: 'missing', reason: 'Second count',
  }],
  ['Confirm shortage #0002 as missing', { action: 'shortage', number: 2, decision: 'missing' }],
  ['Open saved close for 2026-12-13', { action: 'saved', day: '2026-12-13' }],
  ['Set counted cash to ₹300.50', { action: 'cash', amount: '300.50' }],
  ['Set bakery count for batch #0001 to 3', { action: 'count', location: 'bakery', batch: 1, quantity: 3 }],
  ['Set outlet count for batch 2 to 0', { action: 'count', location: 'outlet', batch: 2, quantity: 0 }],
  ['Open close settings', { action: 'settings' }],
  ['Set trading day cutoff to 02:00 IST', { action: 'cutoff', cutoff: '02:00' }],
  ['Set second signer to Owner', { action: 'signer', username: 'owner' }],
  ['Set second signer to owner.', { action: 'signer', username: 'owner.' }],
  ['Clear second signer', { action: 'signer', username: '' }],
  ['Review the night close', { action: 'submit' }], ['Submit night close', { action: 'submit' }],
  ['Sign the night close', { action: 'sign' }],
])('resolve %s locally', (text, result) => {
  expect(closingPrompt(text)).toEqual(result)
})

test.each([
  'Open saved close for 2026-02-29', 'Set trading day cutoff to 24:00', 'Set counted cash to 0.005',
  'Counted cash 1000000.01', 'Counted cash -1', 'Set bakery count for batch 0 to 5',
  'Set outlet count for batch 1 to -1', 'Set bakery count for batch 1 to 1000001',
  'Submit night close and sign', 'Set second signer to owner and sign', 'Set counted cash to 10 and submit',
  "Reconcile today's collections and sign", 'Recount night close and sign', 'Recount previous night close',
  'Mark shortage as found', 'Mark shortage #0 as found', 'Confirm shortage #-1 as missing',
  'Confirm shortage #2147483648 as missing', 'Mark shortage #1.5 as found',
  'Mark shortage #1 and #2 as found', 'Confirm shortage #1 as missing and sign',
  'Show stock shortages and mark shortage #1 as found', 'Confirm shortage #1 as waste',
  'Mark 0 units of shortage #1 as found', 'Mark 1.5 units of shortage #2 as found',
  'Confirm 2 units of shortage #1 as missing', 'Confirm shortage #1 as missing because Shelf check and sign',
  'Mark shortage #1 as found because ' + 'x'.repeat(241), 'Mark shortage #1 as found because PIN 1234',
])('decline %s', text => {
  expect(closingPrompt(text)).toBeUndefined()
})

test('EMP-006 shortage lookup never infers a decision or accepts extra instructions', () => {
  expect(shortageReportPrompt('Review shortage 12')).toEqual({ action: 'report', number: 12 })
  expect(shortageReportPrompt('Review stock shortage #25.')).toEqual({ action: 'report', number: 25 })
  expect(shortageReportPrompt('Review stock shortages')).toEqual({ action: 'report' })
  for (const text of ['Review shortage 0', 'Review shortage #2147483648', 'Review shortage 5 and sign',
    'Review shortage 5 as missing', 'Review shortage 12 for 09012026', 'Show stock shortages']) {
    expect(shortageReportPrompt(text)).toBeUndefined()
  }
})
