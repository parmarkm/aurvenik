import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { directoryInputSchema } from '../../shared/directory'
import { mainStaffRoles, staffRoleLabels, type StaffRole } from '../../shared/staff'
import { privatePrompt, staffPrompt } from '../../shared/staffPrompt'
import { staffPage, type Page } from '../Header'
import { resolveEdit, visibleRoles, type Access } from './access'

const access: Access = {
  hasOrder: false, username: 'owner', team: {
    managedExternally: false, revision: 1, accounts: [{ username: 'owner', role: 'admin', active: true }],
  },
}

test.each(mainStaffRoles)('screen and staff prompts review the same %s account locally', role => {
  const label = staffRoleLabels[role]
  const create = { action: 'create', role, username: 'alex' } as const
  const prompt = 'Create ' + label + ' alex'
  const intent = staffPrompt(prompt)
  expect(intent).toEqual(create)
  expect(staffPrompt('Change role of alex to ' + label)).toEqual({ ...create, action: 'role' })
  expect(staffPrompt('Add staff ' + role + ' alex')).toEqual(create)
  expect(checkRoute('', prompt, 'admin')).toEqual({ destination: 'staff' })
  expect(() => checkRoute('', prompt, 'executive-chef')).toThrow(/account/)
  if (intent?.action !== 'create') throw new Error('Expected an account draft')
  const manual = resolveEdit(access, create)
  expect(resolveEdit(access, intent)).toEqual(manual)
  if (typeof manual === 'string') throw new Error(manual)
  expect(directoryInputSchema.safeParse({
    ...manual.target, revision: 1, operationId: '9dff6c80-e5f4-48c4-b26f-ebd4968885e1', password: 'temporary-secret',
  }).success).toBe(true)
})

test('role names preserve order requests and keep private account changes local', () => {
  expect(staffPrompt('Add café latte')).toBeUndefined()
  expect(privatePrompt('Add cafe latte')).toBe(false)
  for (const text of ['Create executive chef alex 1234', 'Create Café sam 1234', 'Change role of pat to unknown']) {
    expect(staffPrompt(text)).toBeUndefined()
    expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
  }
})

test('existing helpers keep their role without adding helper options to new accounts', () => {
  expect(visibleRoles([])).toEqual(mainStaffRoles)
  expect(visibleRoles([{ username: 'lee', role: 'receiving-helper', active: true }]))
    .toEqual([...mainStaffRoles, 'receiving-helper'])
  expect(staffPrompt('Create dispatch-helper lee')).toBeUndefined()
})

const common: Page[] = ['Dashboard', 'Batches']
const production: Page[] = [...common, 'Recipes', 'Inventory management']
const counter: Page[] = [...common, 'Point of sale', 'Sales', 'Night close']
const all: Page[] = [...production, ...counter.slice(2), 'Staff', 'Activity log', 'Menu items', 'ai', 'general', 'branding', 'receipt']

test.each<[StaffRole | undefined, Page[]]>([
  [undefined, []], ['admin', all], ['executive-chef', [...production, 'Sales', 'Night close']], ['chef', production],
  ['cashier', counter], ['cafe', counter], ['receiving-helper', common], ['dispatch-helper', common],
])('shows only authorized workspaces for %s', (role, expected) => {
  expect(all.filter(page => staffPage(role, page))).toEqual(expected)
})

test('EMP-006 role eligibility alone never opens the shortage workspace for a signed-in Executive Chef', () => {
  const user = { username: 'alex', role: 'executive-chef' as const }
  const session = { user, required: true }
  expect(staffPage(user.role, 'Night close', session)).toBe(false)
  const scope = { blocked: false, materialReceipt: false, productReceipt: false, dispatch: false }
  const restricted = { ...session, scope: { ...scope, review: [] } }
  expect(staffPage(user.role, 'Night close', restricted)).toBe(false)
  expect(staffPage(user.role, 'Night close', { ...session, scope: { ...scope, review: ['bakery'] } })).toBe(true)
  expect(staffPage('admin', 'Night close', { required: true })).toBe(true)
})

test('PAY-04 keeps the Executive Chef refund entry separate from sales and new UPI controls', () => {
  const role = 'executive-chef'
  const user = { username: 'alex', role } as const
  expect(staffPage(role, 'Sales', { user, required: true })).toBe(true)
  expect(checkRoute('', 'Show pre-order refunds', role)).toEqual({ destination: 'sales' })
  expect(() => checkRoute('', 'List today’s receipts', role)).toThrow(/account/)
  expect(() => checkRoute('', 'Review sandbox UPI checkout', role)).toThrow(/account/)
  expect(() => checkRoute('', 'Open sandbox UPI simulator', role)).toThrow(/account/)
})
