import { expect, test } from 'vitest'
import type { BatchPlan } from '../../shared/batches'
import { stockPermission, stockPrompt } from '../../shared/stockPrompt'
import { stockTarget } from './stockTarget'

const owner = { admin: true, dispatch: true, receive: true }
const cashier = { ...owner, admin: false, dispatch: false }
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
  ['Cancel remaining request #1 for batch 1', 'receive'], ['Approve waste report #1 for batch 1', 'admin'],
  ['Reject waste report 1 for batch #1', 'admin'], ['Report 2 units as bakery waste from batch 1', 'dispatch'],
  ['Report 2 units as outlet waste from batch 1', 'receive'],
])('requires the matching permission for %s', (text, permission) => {
  expect(stockPermission(stockPrompt(text)!)).toBe(permission)
})

test.each([
  'Report 0 units as outlet waste from batch 1', 'Approve waste for batch #0',
  'Approve waste report 2 for batch 1 and reject report 1', 'Cancel remaining request #0 for batch 1',
  'Cancel all requests for batch 1', 'Show pending waste for batch 2147483648', 'Approve waste',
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
  expect(target('Approve waste report #2 for batch 1', cashier)).toContain('Only an admin')
  expect(target('Report 2 units as bakery waste from batch 1', cashier)).toContain('Only bakery')
  expect(target('Report 2 units as outlet waste from batch 1', cashier)).toMatchObject({ waste: 2, location: 'outlet' })
  expect(target('Cancel request for batch 1', { ...owner, receive: false })).toContain('Only outlet')
})
