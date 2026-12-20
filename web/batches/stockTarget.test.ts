import { expect, test } from 'vitest'
import type { BatchPlan } from '../../shared/batches'
import { stockPermission, stockPrompt } from '../../shared/stockPrompt'
import { stockTarget } from './stockTarget'

const owner = { reviewStock: true, dispatch: true, receive: true }
const cashier = { ...owner, reviewStock: false, dispatch: false }
const report = { quantity: 1, location: 'outlet' as const, reason: 'Damage', reportedBy: 'sam', reportedAt: '2026-12-12' }
const request = { quantity: 2, requestedAt: '2026-12-12', sent: 1 }
const plan: BatchPlan = {
  operationId: 'batch', productId: 'bread', number: 1, name: 'Bread', manufactured: '2026-12-12',
  expiry: '2026-12-19', menuRevision: 0, recipeRevision: 1, days: 7, quantity: 10, ingredients: [],
  output: { quantity: 10, manufactured: '2026-12-12', expiry: '2026-12-19' },
  replenishments: [{ ...request, operationId: 'first', cancelled: true }, { ...request, operationId: 'second' }],
  waste: [
    { ...report, operationId: 'damaged', status: 'approved' },
    { ...report, operationId: 'wet', status: 'pending' },
    { ...report, operationId: 'torn', status: 'pending' },
  ],
}

function target(text: string, access = owner) {
  return stockTarget([plan], stockPrompt(text)!, access)
}

test.each([
  ['Show pending waste', 'shared'], ['Show pending waste for batch 1', 'shared'],
  ['Cancel remaining request #1 for batch 1', 'receive'], ['Approve waste report #1 for batch 1', 'reviewStock'],
  ['Reject waste report 1 for batch #1', 'reviewStock'], ['Report 2 units as bakery waste from batch 1', 'dispatch'],
  ['Report 2 units as outlet waste from batch 1', 'receive'],
])('requires the matching permission for %s', (text, permission) => {
  expect(stockPermission(stockPrompt(text)!)).toBe(permission)
})

test.each([
  'Report 0 units as outlet waste from batch 1', 'Approve waste for batch #0',
  'Approve waste report 2 for batch 1 and reject report 1', 'Cancel remaining request #0 for batch 1',
  'Cancel all requests for batch 1', 'Show pending waste for batch 2147483648', 'Approve waste',
  'Report 1 unit as bakery waste from batch 1 because Torn and approve waste',
  'Report 1 unit as bakery waste from batch 1 because ' + 'x'.repeat(241),
])('rejects ambiguous and invalid references in %s', text => {
  expect(stockPrompt(text)).toBeUndefined()
})

test('only a uniquely matched pending record can be proposed, using its original number', () => {
  expect(target('Approve waste for batch 1')).toContain('Specify a waste report number')
  expect(target('Approve waste report #1 for batch 1')).toContain('No matching pending')
  expect(target('Reject waste report #3 for batch 1')).toMatchObject({ review: { action: 'reject', id: 'torn' } })
  expect(target('Cancel remaining request for batch #0001', cashier)).toMatchObject({ cancel: 'second' })
  expect(target('Cancel request #1 for batch 1', cashier)).toContain('No matching pending')
  expect(target('Show pending waste')).toEqual({ queue: true })
  expect(target('Show pending waste for batch 1')).toMatchObject({ section: 'Waste', pendingOnly: true })
})

test('local prompts enforce permissions and location before opening a ticket', () => {
  expect(target('Approve waste report #2 for batch 1', cashier)).toContain('Only the owner or executive chef')
  expect(target('Report 2 units as bakery waste from batch 1', cashier)).toContain('Only bakery')
  expect(target('Report 2 units as outlet waste from batch 1', cashier)).toMatchObject({ waste: 2, location: 'outlet' })
  expect(target('Report 1 unit as outlet waste from batch 1 because Torn packet', cashier))
    .toEqual({ number: 1, section: 'Waste', waste: 1, location: 'outlet', wasteReason: 'Torn packet' })
  expect(target('Cancel request for batch 1', { ...owner, receive: false })).toContain('Only outlet')
})

test('expired transfers prefill the physical destination without entering normal receiving or disposal', () => {
  const bakery = { ...owner, reviewStock: false, receive: false }
  const receipt = 'Receive 4 expired units from batch #1 at outlet'
  const returned = 'Return 3 expired units from batch #1 to bakery'
  expect(target(receipt, cashier)).toEqual({ number: 1, section: 'Transfers', expiredTransfer: 4, location: 'outlet' })
  expect(target(returned, bakery)).toEqual({ number: 1, section: 'Transfers', expiredTransfer: 3, location: 'bakery' })
  expect(target(receipt, bakery)).toContain('Only outlet')
  expect(target(returned, cashier)).toContain('Only bakery')
})

test('expired transfers keep the original waste report number for waste decisions', () => {
  const expired = {
    ...report, operationId: 'expired', status: 'pending' as const, expiredTransfer: true as const,
    dispatchLinks: [{ dispatchId: 'dispatch', quantity: 1 }],
  }
  const plans = [{ ...plan, waste: [...plan.waste!, expired] }]
  for (const action of ['approve', 'reject']) {
    const intent = stockPrompt(action + ' waste report #4 for batch 1')!
    expect(stockTarget(plans, intent, owner)).toEqual({ section: 'Waste', number: 1, review: { id: 'expired', action } })
    expect(stockTarget(plans, intent, cashier)).toContain('Only the owner or executive chef')
  }
})
