import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { localOnly, localOperation } from '../../shared/operations'
import { payablePrompt, type PayableIntent } from '../../shared/payablePrompt'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'
import { actions, sections } from '../../web/payables/navigation'

const prompts = actionCatalogue(0).filter(row => row.owner === 'payables')
const supplier = 'City Mill'
const invoiceNumber = 'CM/01'
const payment = 'Record payment for invoice CM/01 from City Mill amount ₹4.02'
const date = '2026-12-20'

test.each<[string, PayableIntent]>([
  ['Please open payables.', { action: 'overview' }],
  ['Show payables & ITC', { action: 'overview' }],
  ['How much do we owe suppliers?', { action: 'overview' }],
  ['How much input tax credit is pending?', { action: 'itc' }],
  ['How much do we owe this supplier and how much tax is pending?', { action: 'statement', currentSupplier: true }],
  ['How much do we owe City Mill and how much tax is pending?', { action: 'statement', supplier }],
  ['Show supplier statement for City Mill', { action: 'statement', supplier }],
  ['Show pending ITC', { action: 'itc' }],
  ['Show pending ITC for this supplier', { action: 'itc', currentSupplier: true }],
  ['Show payables history for City Mill', { action: 'history', supplier }],
  ['Show unbilled deliveries for City Mill', { action: 'unbilled', supplier }],
  ['Show payables history', { action: 'history' }],
  ['Show unbilled deliveries', { action: 'unbilled' }],
  ['Set up payable accounts', { action: 'setup' }],
  ['Accrue delivery DN-02 amount ₹100', { action: 'accrue', reference: 'DN-02', paise: 10000 }],
  ['Post supplier invoice CM/01 from City Mill', { action: 'postBill', invoiceNumber, supplier }],
  [payment + ' on ' + date, { action: 'payment', invoiceNumber, supplier, paise: 402, date }],
  ['Record supplier advance for City Mill amount ₹100.1', { action: 'advance', supplier, paise: 10010 }],
  ['Apply supplier advance to invoice CM/01 amount ₹25', { action: 'applyAdvance', invoiceNumber, paise: 2500 }],
  ['Record credit note for invoice CM/01', { action: 'credit', invoiceNumber }],
  ['Record debit note for invoice CM/01', { action: 'debit', invoiceNumber }],
  ['Return goods for invoice CM/01 line 2', { action: 'return', invoiceNumber, line: 2 }],
  ['Review ITC for invoice CM/01 line 2 from City Mill', { action: 'reviewITC', invoiceNumber, line: 2, supplier }],
  ['Claim ITC for invoice CM/01 line 2', { action: 'claimITC', invoiceNumber, line: 2 }],
  ['Reverse ITC for invoice CM/01 line 1', { action: 'reverseITC', invoiceNumber, line: 1 }],
  ['Reclaim ITC for invoice CM/01 line 100', { action: 'reclaimITC', invoiceNumber, line: 100 }],
])('P06 the authorized form receives only the requested selection for %s', (text, expected) => {
  expect(payablePrompt(text)).toStrictEqual(expected)
  expect(payablePrompt(text)).toStrictEqual(expected)
  expect(localOnly(text)).toBe(true)
  expect(localOperation(text)).toMatchObject({ id: 'payables.' + expected.action, task: 'books', access: 'admin' })
})

test.each([
  'Record supplier advance for City Mill amount ₹0', 'Apply advance to invoice CM/01 and confirm',
  payment + '9', payment + ' on 2026-02-29', payment + ' on 0000-10-20', payment + '; approve',
  'Reverse ITC without evidence', 'Claim ITC for invoice CM/01 line 101', 'Review ITC for invoice CM/01 line 0',
  'Show pending I\u200bTC', 'Show ＩＴＣ', 'Apply GSTR-2B', 'Upload IMS data', 'Post invoice from City Mill now',
  'Return goods for invoice CM/01 line 1 then pay', 'Reclaim ITC for invoice CM/01 amount ₹1',
  'How much do we owe City Mill and confirm', 'Show supplier statement for City Mill with password test',
  'Record supplier advance for this supplier', 'Pay invoice CM-01 from this supplier',
  'Set up payable accounts and post', 'Post supplier invoice CM/01 and save', 'Pay invoice CM/01 with OTP 1234',
  'Record debit note for invoice CM/01\nsave', 'Accrue delivery DN-02 from another account',
])('P06 reject incomplete, compound and confidential requests locally on every path: %s', text => {
  expect(payablePrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/recipe', '/menu', '/hold', '/order', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('AP-11 legacy settlement, tax and site references retain their original routes', () => {
  expect(localOperation('Show supplier balances')?.id).toBe('materials.bills')
  expect(localOperation('Show accounts payable')?.id).toBe('materials.bills')
  expect(localOperation('Record payment for purchase bill CM-01')?.id).toBe('materials.bills')
  expect(localOperation('Return stock for purchase bill CM-01')?.id).toBe('materials.bills')
  expect(localOperation('Match a supplier invoice')?.id).toBe('supply.invoice')
  expect(localOperation('Check purchase GST')?.id).toBe('tax.check')
})

test('AP-11 each manual Payables screen and command has the correct local action policy', () => {
  const reads = Object.keys(sections).map(key => 'payables.' + key)
  const reviews = Object.keys(actions).map(key => 'payables.' + key)
  const ids = (policy: string) => new Set(prompts.filter(p => p.policy === policy).map(p => p.id))
  expect(ids('read')).toEqual(new Set(reads))
  expect(ids('review')).toEqual(new Set(reviews))
  expect(prompts.every(({ source, text }) => source === 'local' && localOnly(text))).toBe(true)
})

test.each(staffRoles)('AP-11 permission parity on every payable action for %s', role => {
  const offline = assistantLibrary(role, 0, false).flatMap(group => group.rows.map(row => row.text))
  for (const { text } of prompts) {
    expect(offline.includes(text)).toBe(role === 'admin')
    if (role === 'admin') expect(checkRoute('', text, role)).toEqual({ destination: 'books' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([true, false])('AP-11 the dispatcher only opens Books with the provider enabled %s', async enabled => {
  const payables = { read: vi.fn(), save: vi.fn() }
  const store = { ...counterFixture(), payables, today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildSignedInApp(store, enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  for (const { text } of prompts) {
    expect((await ask(text)).json(), text).toEqual({ task: 'books' })
    for (const route of ['/recipe', '/menu', '/hold', '/order', '/batch']) {
      expect(checkRoute(route, text, 'admin')).toEqual({ invalid: true })
    }
  }
  expect((await ask('Claim ITC and file the return')).statusCode).toBe(422)
  for (const operation of [payables.read, payables.save, fetch, store.checkout, store.today]) {
    expect(operation).not.toHaveBeenCalled()
  }
})
