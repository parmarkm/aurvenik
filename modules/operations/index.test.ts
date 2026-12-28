import { expect, test, vi } from 'vitest'
import { allowsTask } from './index'
import { askAssistant } from '../../server/assistant'
import { localOperation, permits } from '../../shared/operations'
import { promptExamples, promptLibrary } from '../../shared/promptExamples'
import { staffRoles, type StaffRole } from '../../shared/staff'

const now = Date.parse('2026-12-14T00:00:00Z')
const prompts = Object.values(promptExamples(now)).flat()
const config = { baseUrl: 'http://localhost:4000', requiresKey: true, model: 'default' }

test.each(prompts)('typed route for %s requires neither a model nor a sales read', async text => {
  const read = vi.fn()
  const op = localOperation(text)
  expect(op).toBeDefined()
  await expect(askAssistant(text, read, config)).resolves.toEqual({ task: op!.task })
  expect(read).not.toHaveBeenCalled()
  expect(localOperation(text)).toEqual(op)
})

test('an unsigned operator has no prompt permissions, including shared tasks', () => {
  expect(promptLibrary(undefined, now)).toEqual([])
  for (const text of prompts) expect(permits(undefined, localOperation(text)!)).toBe(false)
})

test('role-specific prompt lists exclude actions outside their workspace or operation permissions', () => {
  for (const role of staffRoles) {
    const visible = promptLibrary(role, now).flatMap(group => group.rows.map(row => row.text))
    const allowed = prompts.filter(text => permits(role, localOperation(text)!))
    expect(visible).toEqual(allowed)
  }
})

test('a recount only refreshes the selected close for staff with counter access', () => {
  const text = 'Recount night close'
  expect(localOperation(text)).toEqual(localOperation('Refresh night close'))
  const shift = promptLibrary('cashier', now).find(group => group.group === 'Night close')
  expect(shift?.rows).toContainEqual({ text, policy: 'read' })
  expect(promptLibrary('chef', now).flatMap(group => group.rows.map(row => row.text))).not.toContain(text)
})

test('counter staff can view shortages and reviewers can request a numbered report or decision', () => {
  const rows = (role: StaffRole) => promptLibrary(role, now).find(group => group.group === 'Night close')?.rows ?? []
  const read = { text: 'Show stock shortages', policy: 'read' }
  expect(rows('chef')).not.toContainEqual(read)
  expect(rows('cashier')).toContainEqual(read)
  for (const text of ['Mark shortage #1 as found', 'Confirm shortage #1 as missing']) {
    expect(localOperation(text)).toMatchObject({ task: 'closing', policy: 'review', access: 'reviewStock' })
    expect(permits('executive-chef', localOperation(text)!)).toBe(true)
    expect(rows('cashier').some(row => row.text === text)).toBe(false)
    expect(rows('admin')).toContainEqual({ text, policy: 'review' })
  }
})

test('EMP-006 the reviewer role ceiling does not allow cash, signing, settings or general closing insights', () => {
  const role = 'executive-chef'
  expect(allowsTask(role, 'closing')).toBe(false)
  const operation = localOperation('Review shortage 12')!
  expect(operation).toEqual({ id: 'closing.report', task: 'closing', policy: 'read', access: 'reviewStock' })
  for (const staff of staffRoles) expect(permits(staff, operation)).toBe(staff === 'admin' || staff === role)
  for (const text of ["Reconcile today's collections", 'Set counted cash to ₹300', 'Sign night close', 'Open close settings', 'Open night close']) {
    const request = localOperation(text)!
    expect(permits(role, request)).toBe(false)
    expect(permits(role, { ...request, access: 'reviewStock' })).toBe(false)
  }
})

test.each<[string, StaffRole, boolean]>([
  ['Dispatch 7 units from batch 1', 'cashier', false],
  ['Dispatch 7 units from batch 1', 'dispatch-helper', true],
  ['Receive 7 units from batch 1', 'receiving-helper', true],
  ['Approve waste report #1 for batch 1', 'chef', false],
  ['Approve packaging Bread bag', 'chef', false],
  ['Show average order value today', 'chef', false],
  ['Set trading day cutoff to 02:00', 'cashier', false],
  ['Set outlet count for batch 1 to 2', 'cashier', true],
  ['Sign night close', 'chef', false],
  ['Reset password for sam', 'admin', true],
])('%s permission for %s', (prompt, role, allowed) => {
  expect(permits(role, localOperation(prompt)!)).toBe(allowed)
})

test('ambiguous or confidential prompts do not reach inference', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  try {
    for (const text of [
      'Add 2 of barcode P000001', 'Configure AI key sample', 'Approve all waste', 'Set business phone to',
      'Mark shortage #1 and #2 as found', 'Confirm shortage as missing', 'Show stock shortages and sign', 'Mark shortage1 as found',
    ]) {
      await expect(askAssistant(text, vi.fn(), config, 'test-key')).rejects.toMatchObject({ statusCode: 422 })
    }
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
