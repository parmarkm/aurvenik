import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation } from '../../shared/operations'
import { staffRoles } from '../../shared/staff'
import { workforcePrompt } from '../../shared/workforcePrompt'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const add = 'Add employee E01 named Asha Rao as Pastry chef'
const assign = 'Set duties for employee E01 to '
const link = 'Link employee E01 to chef'
const map = 'Map bakery BAK and outlet CAF'
const ask = (prompt: string) => ({ method: 'POST', url: '/api/assistant', payload: { prompt } }) as const

test('EMP-007 employee details keep names and job titles separate from login authority', () => {
  expect(workforcePrompt(add)).toEqual({ action: 'add', code: 'E01', name: 'Asha Rao', job: 'Pastry chef' })
  expect(workforcePrompt('Please edit employee e-01 named मीरा शाह as Executive Chef')).toEqual({
    action: 'edit', code: 'E-01', name: 'मीरा शाह', job: 'Executive Chef',
  })
  expect(workforcePrompt('Add employee')).toEqual({ action: 'add' })
  expect(workforcePrompt(link)).toEqual({ action: 'link', code: 'E01', username: 'chef' })
  expect(workforcePrompt(link + '.')).toEqual({ action: 'link', code: 'E01', username: 'chef.' })
  expect(workforcePrompt('Show access for employee e01')).toEqual({ action: 'access', code: 'E01' })
  expect(workforcePrompt('Restore employee E01')).toEqual({ action: 'restore', code: 'E01' })
  expect(workforcePrompt('Retire employee E01')).toEqual({ action: 'retire', code: 'E01' })
})

test('EMP-007 named positions stay distinct even at the same site', () => {
  expect(workforcePrompt(map)).toEqual({ action: 'mapping', bakeryCode: 'BAK', outletCode: 'CAF' })
  expect(workforcePrompt('Map bakery hq and outlet HQ')).toEqual({ action: 'mapping', bakeryCode: 'HQ', outletCode: 'HQ' })
  expect(workforcePrompt('Map outlet CAF')).toEqual({ action: 'mapping', outletCode: 'CAF' })
  expect(workforcePrompt('Map bakery BAK')).toEqual({ action: 'mapping', bakeryCode: 'BAK' })
})

test('EMP-007 duties require a complete explicit list or none', () => {
  const text = assign + 'material receipt, dispatch, bakery review and outlet review'
  expect(workforcePrompt(text)).toEqual({
    action: 'assign', code: 'E01', duties: ['materialReceipt', 'dispatch', 'bakeryReview', 'outletReview'],
  })
  expect(workforcePrompt(text)).toEqual(workforcePrompt(text))
  expect(workforcePrompt(assign + 'product receipt')?.duties).toEqual(['productReceipt'])
  expect(workforcePrompt(assign + 'receive materials and review bakery shortages')?.duties)
    .toEqual(['materialReceipt', 'bakeryReview'])
  expect(workforcePrompt(assign + 'none')?.duties).toEqual([])
})

test.each([
  'Show employee E01 payroll', 'salaries for Asha', 'what is her pay slip?', 'Export personnel data',
  'Show employeeID 123', 'Show employee123', 'Show employee-code E01 and save',
  'Add employee 000000000000000000000', 'Show employ\u200bee E01', 'Add ｅmployee E01', 'Map bakery X',
  'Show employee E01 PIN 1234', add + ' then save', add + ' and approve', add + '\nDelete employee E01',
  'Link employee E01 to local-demo', link + ' with password secret', map + ' and cafe AAA', 'Map bakery',
  assign, assign + 'salary', assign + 'dispatch and dispatch', assign + 'none and dispatch',
  assign + 'bakery review and delete employee E02', 'Receive salary for E01', 'Give employee E01 admin privileges',
])('EMP-007 unsupported requests stay local across all assistant handlers: %s', text => {
  expect(workforcePrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/order', '/hold', '/menu', '/batch', '/recipe']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test.each(staffRoles)('EMP-007 the account role controls employee reads and reviews for %s', role => {
  for (const text of ['Show employees', add, link, map, assign + 'dispatch', 'Retire employee E01', 'Show employee history']) {
    expect(localOnly(text)).toBe(true)
    expect(localOperation(text)).toMatchObject({ task: 'staff', access: 'admin' })
    if (role === 'admin') expect(checkRoute('', text, role)).toEqual({ destination: 'staff' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([true, false])('EMP-007 routing never calls a provider or writes employee data, model configured %s', async enabled => {
  const workforce = { read: vi.fn(), save: vi.fn(), scope: vi.fn() }
  const model = { baseUrl: 'http://127.0.0.1:4000', model: 'default' }
  const store = { ...counterFixture(), today: vi.fn(), checkout: vi.fn(), workforce, settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildSignedInApp(store, enabled ? model : undefined)
  onTestFinished(() => app.close())
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(() => { vi.unstubAllGlobals() })
  for (const text of ['Show employees', 'Show employee history', add, link, map, assign + 'dispatch']) {
    expect((await app.inject(ask(text))).json()).toEqual({ task: 'staff' })
  }
  expect((await app.inject(ask('Pay salary to Asha Rao'))).statusCode).toBe(422)
  expect(fetch).not.toHaveBeenCalled()
  expect(workforce.save).not.toHaveBeenCalled()
})
