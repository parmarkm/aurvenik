import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOperation } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { returnAllowed, type ReturnAction } from '../../shared/returns'
import { returnPrompt } from '../../shared/returns/prompt'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const counter = ['admin', 'cashier', 'cafe']
const prompts: [string, ReturnAction, string[], string][] = [
  ['Show sale returns', 'list', counter, 'read'],
  ['Show sale return for receipt 12', 'lookup', counter, 'read'],
  ['Review the reversal for receipt 12', 'approve', ['admin'], 'review'],
  ['Record refund for receipt 12', 'record', counter, 'review'],
]
const blocked = { blocked: true, materialReceipt: false, productReceipt: false, dispatch: false, review: [] }

test.each(prompts)('OB-03G G4 · screen and prompt respect the same role and scope for %s', (text, action, roles, policy) => {
  expect(returnPrompt(text)).toEqual(action === 'list' ? { action } : { action, receipt: 12 })
  expect(localOperation(text)).toMatchObject({ id: 'saleReturns.' + action, task: 'sales', policy })
  for (const role of staffRoles) {
    const visible = assistantLibrary(role, 0, false).some(group => group.rows.some(row => row.text === text))
    expect(visible).toBe(roles.includes(role))
    expect(returnAllowed(role, action)).toBe(visible)
    if (visible) expect(checkRoute('', text, role)).toEqual({ destination: 'sales' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
    expect(() => checkRoute('', text, role, blocked)).toThrow(/account/)
  }
})

test('OB-03G G4 · request the receipt when unspecified and keep advance refunds separate', () => {
  expect(returnPrompt('Please review the reversal for this bill.')).toEqual({ action: 'approve' })
  expect(checkRoute('', 'Review the reversal for this bill', 'admin')).toEqual({ destination: 'sales' })
  expect(returnPrompt('Show refund for receipt #0012')).toEqual({ action: 'lookup', receipt: 12 })
  expect(localOperation('Return stock for purchase bill CM-01')).toMatchObject({ id: 'materials.bills' })
  expect(localOperation('Record advance refund for pre-order B12')).toMatchObject({ id: 'refunds.record' })
})

test.each([
  'Record refund for receipt 12 and pay cash', 'Show sale returns for Buyer 99', 'Approve a sale return',
  'Review the reversal for receipt -1', 'Show return for receipt 0', 'Record refund for receipt 12.1',
  'Show sale return for receipt 2147483648', 'Confirm refund for receipt 12', 'Record ref\u200bund for receipt 123',
])('OB-03G G4 · keep private, ambiguous or mixed requests local · %s', text => {
  expect(returnPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  for (const path of ['', '/order', '/menu', '/hold', '/recipe', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('OB-03G G4 · route locally without forwarding a receipt or authorizing a refund', async () => {
  const provider = vi.fn()
  const saleReturns = { pending: vi.fn(), lookup: vi.fn(), review: vi.fn(), confirm: vi.fn() }
  const settings = { read: async () => ({}), write: vi.fn() }
  const store = { ...counterFixture(), saleReturns, settings, checkout: vi.fn(), today: vi.fn() }
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  vi.stubGlobal('fetch', provider)
  for (const [prompt] of prompts) {
    const response = await app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
    expect(response.json()).toEqual({ task: 'sales' })
  }
  for (const call of [provider, ...Object.values(saleReturns), store.checkout, store.today]) expect(call).not.toHaveBeenCalled()
})
