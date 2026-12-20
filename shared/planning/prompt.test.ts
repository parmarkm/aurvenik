import { expect, test } from 'vitest'
import { localOnly, localOperation, permits } from '../operations'
import { alertPrompt } from './prompt'

test.each([
  ['Show me stock alerts', 'attention'], ['What will run out?', 'risk'],
  ['Which ingredients may go out of stock?', 'risk'], ['What should I order today?', 'urgent'],
  ['Show suppliers with credit', 'credit'], ['Show expensive materials', 'cost'],
  ['Show seasonal risks', 'cycle'], ['Show expiring materials', 'expiry'], ['Show stock forecast', 'all'],
])('%s opens the inventory view for production staff only', (text, filter) => {
  expect(alertPrompt(text)).toEqual({ filter })
  const operation = localOperation(text)!
  expect(operation).toEqual({ id: 'alerts', access: 'production', task: 'inventory', policy: 'read' })
  expect(permits('chef', operation)).toBe(true)
  expect(permits('cashier', operation)).toBe(false)
  expect(permits('cafe', operation)).toBe(false)
})

test('identify one material without authorizing a change', () => {
  expect(alertPrompt('When will Wheat flour run out?')).toEqual({ filter: 'all', item: 'Wheat flour' })
  expect(alertPrompt('Show forecast for ING-0001')).toEqual({ filter: 'all', item: 'ING-0001' })
  expect(alertPrompt('Open festival calendar')).toEqual({ filter: 'cycle', calendar: true })
  expect(localOperation('Draft an indent from forecast')).toMatchObject({ id: 'alerts', policy: 'review' })
})

test('only stock reviewers can stage calendar changes and dates have to be explicit', () => {
  const phrase = 'Add festival Diwali from 2026-11-08 to 2026-11-12'
  const operation = localOperation(phrase)!
  expect(operation).toMatchObject({ access: 'reviewStock', policy: 'review' })
  expect(permits('chef', operation)).toBe(false)
  expect(permits('admin', operation)).toBe(true)
  expect(alertPrompt(phrase)?.period).toEqual({
    action: 'add', details: { type: 'festival', name: 'Diwali', start: '2026-11-08', end: '2026-11-12' },
  })
})

test.each([
  'Show forecast for Wheat flour and order more', 'Show stock alerts; confirm all', 'Send an indent from forecast',
  'Add season Monsoon from 2026-02-30', 'Add festival Diwali from 2026-11-08 to 2026-10-01',
  'Change season Monsoon to 2026-06-02', 'Remove festival Diwali starting 2026-11-08 and save',
  'Add season Winter from 2026-11-08 to 2028-01-04', 'Create indent from forecast for 2026-02-29',
])(
  'mixed or unsupported instructions stay out of model proposals · %s', text => {
    expect(alertPrompt(text)).toBeUndefined()
    expect(localOnly(text)).toBe(true)
  })
