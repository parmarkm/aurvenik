import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { customerPrompt, erasurePrompt } from '../../shared/customerPrompt'
import { localOnly, localOperation } from '../../shared/operations'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const accepted = ['Review customer erasure', 'Erase customer profile', 'Please review customer erasure.']
const privateText = [
  'Review customer erasure and approve it', 'Erase customer profile 9876543210', 'Erase customer profile; add coffee',
  'Review customer erasure for visitor@example.invalid', 'Erase customer profile\nthen save', 'Erase customer profile with consent',
  'visitor@example.invalid', 'Two teas for visitor ＠ example.invalid', 'Add a coffee for visitor @ example . invalid',
  '27ABCDE1234F1Z0', 'One tea for २७ABCDE१२३४F१Z०', 'Use 27 AB+CDE 1234 F1Z0 and add one tea',
]
const proposals = ['/recipe', '/menu', '/hold', '/order', '/batch']

test.each(accepted)('DP-03 · only the Owner may open the manual review for %s', text => {
  expect(erasurePrompt(text)).toBe(true)
  expect(customerPrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  expect(localOperation(text)).toStrictEqual({ id: 'customers.erase', task: 'order', access: 'admin', policy: 'manual' })
  for (const role of [undefined, ...staffRoles]) {
    if (role === 'admin') expect(checkRoute('', text, role)).toEqual({ destination: 'order' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
  for (const path of proposals) expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
})

test.each(privateText)('DP-02 · private data and mixed approvals stay local for %s', text => {
  expect(erasurePrompt(text)).toBe(false)
  expect(localOnly(text)).toBe(true)
  for (const path of ['', ...proposals]) expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
})

test('DP-02 · existing local business routes and ordinary amounts still work', () => {
  expect(localOperation('Edit supplier City Mill with GSTIN 29ABCDE1234F1Z1')?.id).toBe('procurement.supplier')
  expect(localOperation('Set company email to accounts@example.invalid')?.id).toBe('profile.contacts')
  expect(localOnly('One tea @ 20')).toBe(false)
})

function review(enabled: boolean) {
  const customers = { lookup: vi.fn(), find: vi.fn(), save: vi.fn(), verify: vi.fn(), target: vi.fn(), erase: vi.fn() }
  const store = {
    ...counterFixture(), customers, today: vi.fn(), checkout: vi.fn(),
    settings: { read: async () => ({}), write: vi.fn() },
  }
  const model = enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined
  const app = buildSignedInApp(store, model)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  return { ask, fetch, customers }
}

test.each([true, false])('DP-03 · no data access, erasure or model call on dispatch, model enabled %s', async enabled => {
  const { ask, fetch, customers } = review(enabled)
  for (const text of accepted) expect((await ask(text)).json()).toStrictEqual({ task: 'order' })
  for (const text of privateText) {
    const response = await ask(text)
    expect(response.statusCode, text).toBe(422)
    expect(response.body).not.toContain(text)
  }
  for (const call of [fetch, ...Object.values(customers)]) expect(call).not.toHaveBeenCalled()
})
