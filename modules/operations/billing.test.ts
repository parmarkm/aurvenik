import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { billingPrompt, type BillingIntent } from '../../shared/billingPrompt'
import { localOnly, localOperation } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const examples = actionCatalogue(0).filter(row => row.owner === 'billing')

test.each<[string, BillingIntent]>([
  ['Configure POS billing', { action: 'setup', pos: 'configure' }],
  ['Show POS billing status', { action: 'setup', pos: 'status' }],
  ['Pause automatic billing', { action: 'setup', pos: 'pause' }],
  ['Please prepare this wholesale invoice.', { action: 'issue', market: 'wholesale' }],
  ['Prepare a retail invoice for 2 Cappuccino', { action: 'issue', market: 'retail', quantity: 2, product: 'Cappuccino' }],
  ['Bill receipt #8', { action: 'receipt', receipt: 8 }],
  ['Show receivables', { action: 'receivables' }],
  ['Prepare credit note for billing document 3 line 1 amount ₹0.05', { action: 'credit', revision: 3, line: 1, amount: 5 }],
  ['Cancel pre-order B2', { action: 'cancel', revision: 2 }],
  ['Reprint invoice B5', { action: 'reprint', revision: 5 }],
])('SAL-10 · select one source without claiming approval · %s', (text, intent) => {
  expect(billingPrompt(text)).toStrictEqual(intent)
  expect(localOperation(text)?.id).toBe('billing.' + intent.action)
  expect(localOnly(text)).toBe(true)
})

test.each([
  'Prepare this wholesale invoice and approve', 'Reprint billing document 0', 'Send buyer invoice to a@b.com',
  'Prepare credit note for billing document 3 line 32', 'Prepare credit note for billing document 5 line 1 amount ₹1.005',
  'Configure billing terms with password demo', 'Fulfil pre-order 6 then issue', 'Prepare a retail invoice for 2 Latte and save',
  'Review ＢＩＬＬＩＮＧ for buyer 27ABCDE1234F1Z5', 'Prepare invoice for Example Foods', 'Open billing; confirm', 'Cancel pre-order 2 and pay a refund',
])('SAL-10 · no provider fallback for private or combined instructions · %s', text => {
  expect(billingPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  for (const path of ['', '/order', '/recipe', '/batch', '/menu', '/hold']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test.each(staffRoles)('SAL-10 · billing choices and server authority match for %s', role => {
  const library = assistantLibrary(role, 0, false).flatMap(group => group.rows.map(row => row.text))
  for (const { text } of examples) {
    expect(library.includes(text)).toBe(role === 'admin')
    if (role === 'admin') expect(checkRoute('', text, role)).toEqual({ destination: 'books' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([true, false])('SAL-10 · no model call or mutation with provider enabled %s', async enabled => {
  const provider = vi.fn()
  const billing = { read: vi.fn(), save: vi.fn(), preview: vi.fn(), document: vi.fn() }
  const store = { ...counterFixture(), billing, checkout: vi.fn(), today: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildSignedInApp(store, enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  vi.stubGlobal('fetch', provider)
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  for (const { text } of examples) expect((await ask(text)).json(), text).toEqual({ task: 'books' })
  expect((await ask('Prepare this wholesale invoice for buyer PRIVATE')).statusCode).toBe(422)
  for (const call of [provider, ...Object.values(billing), store.checkout]) expect(call).not.toHaveBeenCalled()
})
