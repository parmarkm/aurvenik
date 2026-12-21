import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { localOnly, localOperation } from '../../shared/operations'
import { mentionsOtpConfiguration, otpPrompt } from '../../shared/otpPrompt'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const examples = actionCatalogue(0).filter(row => row.owner === 'otp')
const rejected = [
  'Enable customer OTP and save', 'Enable OTP then add a coffee', 'Disable OTP; show sales',
  'Open OTP settings\nthen edit', 'Open OTP settings 123456', 'Read OTP token',
  'Turn on customer OTP for +44 7700 900400', 'Enable customer OTP 432109',
  'Configure OTP gateway https://example.invalid', 'Enter gateway_token test-only',
  'Set receipt footer to OTP gateway', 'Set business name to Bearer test-only',
  'Add a coffee and set gateway token test-only', 'Set AURVENIK_CUSTOMER_OTP_TOKEN=test-only',
  'Authorization: Bearer test-only', 'Configure ＯＴＰ gateway with key test-only',
  'Add coffee and update SMS gateway', 'Set O.T.P. gateway to example.invalid',
]

test.each([
  ['Please open the customer OTP settings.', 'open'], ['View OTP settings', 'open'],
  ['Enable OTP', 'enable'], ['Turn on customer OTP', 'enable'],
  ['Configure the OTP gateway', 'configure'], ['Set up customer OTP gateway', 'configure'],
  ['Disable OTP', 'disable'], ['Turn off customer OTP', 'disable'],
])('OTP-01 to OTP-04 · only the requested draft is passed to Settings for %s', (text, action) => {
  expect(otpPrompt(text)).toStrictEqual({ action })
  expect(localOnly(text)).toBe(true)
  expect(localOperation(text)).toMatchObject({ task: 'general', id: 'otp.' + action, access: 'admin' })
})

test.each(staffRoles)('OTP-01 · prompt help and server permissions agree for %s', role => {
  const visible = assistantLibrary(role, 0, false).flatMap(group => group.rows.map(row => row.text))
  const blocked = { blocked: true, dispatch: false, materialReceipt: false, productReceipt: false, review: [] }
  expect(examples).toHaveLength(4)
  for (const { text } of examples) {
    expect(visible.includes(text)).toBe(role === 'admin')
    if (role === 'admin') expect(checkRoute('', text, role)).toEqual({ destination: 'general' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
    expect(() => checkRoute('', text, role, blocked)).toThrow(/account/)
  }
})

test('OTP-05 · customer verification and staff account controls keep their own permissions', () => {
  expect(localOperation('Verify customer phone')).toMatchObject({ id: 'customers.verify', access: 'counter' })
  expect(localOperation('Enable staff sam')).toMatchObject({ id: 'staff.enable', access: 'admin' })
  expect(checkRoute('', 'SMS 432109', 'admin')).toEqual({ invalid: true })
})

test.each(rejected)('OTP-03 · reject mixed requests and credentials in local and remote paths (%s)', text => {
  expect(mentionsOtpConfiguration(text)).toBe(true)
  expect(otpPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/recipe', '/menu', '/hold', '/order', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test.each([true, false])('OTP-01 · prompts never call models or change preferences, model enabled %s', async enabled => {
  const settings = { read: async () => ({}), write: vi.fn() }
  const store = { ...counterFixture(), today: vi.fn(), checkout: vi.fn(), settings }
  const model = enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined
  const app = buildSignedInApp(store, model)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  for (const { text } of examples) expect((await ask(text)).json()).toEqual({ task: 'general' })
  for (const text of rejected) {
    const response = await ask(text)
    expect(response.statusCode).toBe(422)
    expect(response.body).not.toMatch(/test-only|example.invalid|123456|432109/)
  }
  expect(fetch).not.toHaveBeenCalled()
  expect(settings.write).not.toHaveBeenCalled()
})
