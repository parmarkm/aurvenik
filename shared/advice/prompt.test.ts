import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation, permits } from '../operations'
import { promptLibrary } from '../promptExamples'
import { hasStaffPermission, staffRoles } from '../staff'
import { advicePrompt } from './prompt'

test.each([
  ['Show forecast accuracy for Cappuccino', { history: true, product: 'Cappuccino' }],
  ['View forecast history', { history: true }],
  ['What should I bake today?', {}],
  ['what should we make?', {}],
  ['Show production advice', {}],
  ['Open production advice for today', {}],
  ['Show me production advice for Butter Croissant', { product: 'Butter Croissant' }],
  ['Show production advice for Butter Croissant with a sales target of 14', { product: 'Butter Croissant', target: 14 }],
  ['Check production for Cappuccino with a sales target of 0', { product: 'Cappuccino', target: 0 }],
  ['Check production for Cookies & Cream with a sales target of 9999?', { product: 'Cookies & Cream', target: 9999 }],
  ['How many Sourdough Loaf should I make today?', { product: 'Sourdough Loaf' }],
  ['How many Cappuccino should I prepare today?', { product: 'Cappuccino' }],
  ['How many  Cookies & Cream (XL) should we serve?', { product: 'Cookies & Cream (XL)' }],
  ['Show production advice for Made to Order Tart', { product: 'Made to Order Tart' }],
  ['Show production advice for Nu’Ark Café 2.0', { product: 'Nu’Ark Café 2.0' }],
] as const)('local production advice is a read, never a batch plan · %s', (text, request) => {
  expect(advicePrompt(text)).toEqual(request)
  expect(localOperation(text)).toEqual({ id: 'productionAdvice', access: 'production', task: 'batch', policy: 'read' })
  expect(checkRoute('', text, 'chef')).toEqual({ destination: 'batch' })
  expect(checkRoute('/batch', text, 'chef')).toEqual({ invalid: true })
})

test.each(staffRoles)('the production-only prompt respects %s in the library and at the API', role => {
  const text = 'What should I bake today?'
  const allowed = hasStaffPermission(role, 'production')
  const list = promptLibrary(role, Date.now()).flatMap(group => group.rows)
  expect(list.some(row => row.text === text && row.policy === 'read')).toBe(allowed)
  expect(permits(role, localOperation(text)!)).toBe(allowed)
  if (allowed) expect(checkRoute('', text, role)).toEqual({ destination: 'batch' })
  else expect(() => checkRoute('', text, role)).toThrow(/account/)
})

test.each([
  'Show forecast accuracy for', 'Show forecast history for Tea and start a batch',
  'Show production advice for', 'Show production advice for ' + 'a'.repeat(65),
  'Show production advice for Butter Croissant and start batch 1',
  'Show production advice for Cookies & Cream and charge ₹100',
  'Show production advice for Bread; send to outlet', 'Show production advice for Tea\nOrder 10',
  'What should I bake today and order a coffee?', 'How many Cappuccino can I serve today?',
  'How many Sourdough Loaf should we make tomorrow?',
  'Show production advice with a sales target of 10',
  'Show production advice for today with a sales target of 10',
  'Show production advice for Bread with a sales target',
  'Show production advice for Bread with a sales target of -1',
  'Show production advice for Bread with a sales target of 2.5',
  'Check production for Tea with a sales target of 10000',
  'Check production for Tea with a sales target of 5 and start a batch',
  'Check production for Tea with a sales target of 5 with a sales target of 6',
  'Set sales target for Tea to 10',
])('ambiguous, unsupported and mixed advice requests stay local · %s', text => {
  expect(advicePrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  expect(checkRoute('', text, 'chef')).toEqual({ invalid: true })
})

test('production dashboard, material forecast and a normal bakery plan keep their own workflows', () => {
  expect(localOperation('Check production for Bread')).toMatchObject({ id: 'dashboard', task: 'dashboard' })
  expect(localOperation('Show production status')).toMatchObject({ id: 'dashboard', task: 'dashboard' })
  expect(localOperation('What should I order today?')).toMatchObject({ id: 'alerts', task: 'inventory' })
  expect(localOperation('Show forecast for Wheat flour')).toMatchObject({ id: 'alerts', task: 'inventory' })
  expect(checkRoute('/batch', 'Plan 10 bread packets, mfg today, exp +7 days', 'chef')).toEqual({})
})
