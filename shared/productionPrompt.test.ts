import { expect, test } from 'vitest'
import { hasStaffPermission, staffRoles } from './staff'
import { mutationPermission } from '../server/staff-policy'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOperation } from './operations'
import { productionPrompt } from './productionPrompt'

test.each([
  ['Set batch #1 stage to proofing', { number: 1, action: 'stage', stage: 'Proofing' }],
  ['Record 8 units completed for batch #1, expiry +3 days', { number: 1, action: 'output', quantity: 8, days: 3 }],
  ['Record 1 unit produced for batch 1, exp +0 days', { number: 1, action: 'output', quantity: 1, days: 0 }],
  ['Record 8 packets produced for batch #1 expires 2026-12-31', { number: 1, action: 'output', quantity: 8, expiry: '2026-12-31' }],
] as const)('a production request prepares a single review and requires chef access · %s', (text, draft) => {
  expect(productionPrompt(text)).toEqual(draft)
  expect(localOperation(text)).toMatchObject({ task: 'batch', policy: 'review', access: 'production' })
  expect(checkRoute('', text, 'chef')).toEqual({ destination: 'batch' })
  expect(checkRoute('/batch', text, 'chef')).toEqual({ invalid: true })
  expect(() => checkRoute('', text, 'cashier')).toThrow(/account/)
})

test('a label request is a shared preview, printing stays manual', () => {
  const text = 'Reprint batch label #0001'
  expect(productionPrompt(text)).toEqual({ action: 'label', number: 1 })
  expect(localOperation(text)).toMatchObject({ task: 'batch', policy: 'manual', access: 'shared' })
  expect(checkRoute('', text, 'cashier')).toEqual({ destination: 'batch' })
  expect(mutationPermission('PUT', '/api/batches/1/label')).toBe('label')
  for (const role of staffRoles) expect(hasStaffPermission(role, 'label')).toBe(true)
})

test.each([
  'Set batch #1 stage to done', 'Set batch 0 stage to packing', 'Set batch #1 stage to baking and dispatch 7 units',
  'Record 2 units completed for batch #2 expiry +366 days', 'Record 2 units completed for batch 10 expiry 2027-02-29',
  'Record 0 units produced for batch 3 exp +3 days', 'Print batch label #2 and confirm', 'Reprint batch label #2147483648',
])('incomplete production commands never reach another model operation · %s', text => {
  expect(localOperation(text)).toBeUndefined()
  expect(checkRoute('', text, 'chef')).toEqual({ invalid: true })
})
