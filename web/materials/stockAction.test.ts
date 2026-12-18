import { expect, test } from 'vitest'
import { inventoryPrompt, type InventoryBalance, type InventoryReview, type InventoryView } from '../../shared/inventory'
import { resolveDraft, signed } from './stockAction'

const flour: InventoryBalance = {
  kind: 'ingredient', name: 'Flour', key: 'flour', received: 600, used: 100,
  pending: 0, adjusted: 0, disposed: 0, onHand: 500, available: 500,
}
const packaging: InventoryBalance = { ...flour, kind: 'packaging' }
const stock: InventoryView = { balances: [flour, packaging], reviews: [], movements: [], revision: 'abc' }
const report: InventoryReview = {
  action: 'count', name: 'Flour', kind: 'ingredient', quantity: 400, reason: 'Shift check', status: 'pending',
  expected: 500, actor: 'chef', at: '2026-12-13T09:00:00Z', operationId: 'test',
}
const pending = { ...stock, reviews: [report] }

function prompt(text: string) {
  const intent = inventoryPrompt(text)
  if (!intent || intent.action === 'show') throw new Error('Expected an inventory action')
  return intent
}

test('a prompt goes to the same material as the count button and pre-fills editable values', () => {
  const manual = resolveDraft(stock, false, { action: 'count', name: 'Flour', kind: 'ingredient' })
  const request = prompt('Count 0 g of flour because morning check')
  const result = resolveDraft(stock, false, request)
  expect(manual).toEqual({ action: 'count', balance: flour, quantity: '', reason: '' })
  expect(result).toEqual({ action: 'count', balance: flour, quantity: '0', reason: 'morning check' })
  expect(resolveDraft(stock, false, request)).toEqual(result)
})

test('an ingredient report does not block packaging of the same name', () => {
  expect(resolveDraft(pending, false, prompt('Dispose 2 units of Flour because torn')))
    .toEqual({ action: 'dispose', balance: packaging, quantity: '2', reason: 'torn' })
  expect(resolveDraft(pending, false, prompt('Dispose 2 g of Flour because wet'))).toMatch(/waiting/)
  expect(resolveDraft(stock, false, prompt('Dispose 2 g of Salt because wet'))).toMatch(/No stock/)
})

test('decisions require stock review permission and an exact pending report', () => {
  const request = prompt('Approve ingredient flour')
  expect(resolveDraft(pending, false, request)).toMatch(/owner or executive chef/)
  expect(resolveDraft(pending, true, request)).toEqual({ action: 'approve', report })
  expect(resolveDraft(pending, true, prompt('Reject packaging flour'))).toMatch(/No pending/)
  expect(resolveDraft({ ...stock, reviews: [{ ...report, status: 'approved' }] }, true, request)).toMatch(/No pending/)
})

test('signed shortages remain visible and cannot be reported for disposal', () => {
  const short = { ...stock, balances: [{ ...flour, onHand: -1, available: -1 }] }
  expect(resolveDraft(short, false, prompt('Dispose 1 g of flour because wet'))).toMatch(/no available/)
  expect(signed(-1, 'ingredient')).toBe('-1 g')
  expect(signed(2, 'packaging')).toBe('+2 units')
})

test('expired quantities remain eligible for disposal, subject to stock review', () => {
  const expired = { ...flour, available: 0, expired: 500 }
  const view = { ...stock, balances: [expired] }
  expect(resolveDraft(view, false, prompt('Dispose 500 g of Flour because expired'))).toMatchObject({
    action: 'dispose', balance: expired, quantity: '500',
  })
})
