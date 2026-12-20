import { randomUUID } from 'node:crypto'
import { outletReceiptSchema } from './batches'
import { productionSchedulePrompt } from './productionSchedule'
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
  ['Record 6 units produced for batch 1 expiry +3 days because Delivery expected', {
    number: 1, action: 'output', quantity: 6, days: 3, shortageReason: 'Delivery expected',
  }],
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
  'Record 8 units produced for batch 1 expiry +3 days because Check and dispatch 2 units',
  'Start batch 1 ready 2026-12-21 08:00 IST, stage Selling',
  'Update batch 1 ready 2026-12-21 08:00 IST because Delivery expected',
  'Start batch 1 ready 2026-12-21 08:00 IST because Waiting and sell it',
])('incomplete production commands never reach another model operation · %s', text => {
  expect(localOperation(text)).toBeUndefined()
  expect(checkRoute('', text, 'chef')).toEqual({ invalid: true })
})

test('the local start prompt accepts a smaller run, while updates and transfers cannot change usage', () => {
  const request = 'Start batch #12 for 6 units, ready 2026-12-13 16:30 IST'
  expect(productionSchedulePrompt(request)).toEqual({ number: 12, startQuantity: 6, expectedReadyAt: '2026-12-13T16:30+05:30' })
  expect(productionSchedulePrompt(request.replace('Start', 'Update'))).toBeUndefined()
  expect(productionSchedulePrompt(request.replace('6 units', '0 units'))).toBeUndefined()
  expect(outletReceiptSchema.safeParse({ quantity: 1, operationId: randomUUID(), shortageReason: 'Wrong endpoint' }).success).toBe(false)
})

test('the chef may suggest a start stage and explanation but cannot supply the inventory revision', () => {
  const request = 'Start batch 1 for 6 units ready 2026-12-21 08:00 IST, stage Baking because Delivery expected'
  expect(productionSchedulePrompt(request)).toEqual({
    number: 1, startQuantity: 6, stage: 'Baking', expectedReadyAt: '2026-12-21T08:00+05:30', shortageReason: 'Delivery expected',
  })
  expect(checkRoute('', request, 'chef')).toEqual({ destination: 'batch' })
  expect(() => checkRoute('', request, 'cashier')).toThrow(/account/)
})
