import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { customerPrompt, type CustomerIntent } from '../../shared/customerPrompt'
import { localOnly, localOperation } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const prompts = actionCatalogue(0).filter(row => row.owner === 'customers')
const phone = '+919876543210'
const proposals = ['/recipe', '/menu', '/hold', '/order', '/batch']
const mixed = [
  'Use 123456 for verification', 'Code: 123456 for verification', 'SMS 432109', 'verify 123456 please',
  'Use 123-456 for verification', 'Code: 1 2 3 4 5 6', 'SＭS ４３２.１０９', 'verify १ २ ३ ४ ५ ६ please',
  '43 21 09 by SMS', '123/456 is the code', 'Add coffee and verify 123456', 'One tea for 98765 43210',
  'Two teas for +44 (7700) 900 123', 'One coffee for +१ (२०२) ५५५ ०१००', 'Call 98765+43210',
  'Add barcode 00123456 and notify ९८७६५ ४३२१०', 'OTP 432109 for ' + phone,
]

test.each<[string, CustomerIntent]>([
  ['Find this consenting customer', { action: 'find' }],
  ['Please look up a customer by phone 98765 43210.', { action: 'find', phone }],
  ['Add a customer', { action: 'create' }],
  ['Create a new customer with mobile number +91 (98765) 43210', { action: 'create', phone }],
  ['Edit customer', { action: 'edit' }],
  ['Update customer billing details +44 7700 900123', { action: 'edit', phone: '+447700900123' }],
  ['Review customer permissions', { action: 'permissions' }],
  ['Show customer consent 98765.43210', { action: 'permissions', phone }],
  ['Show customer order history', { action: 'history' }],
  ['Show this customer’s purchase history for 98765-43210', { action: 'history', phone }],
  ['Verify customer phone', { action: 'verify' }],
  ['Verify customer mobile number 9876543210', { action: 'verify', phone }],
  ['Link customer to this order', { action: 'link' }],
  ['Attach this customer to the cart 9876543210', { action: 'link', phone }],
  ['Continue as walk-in', { action: 'unlink' }],
  ['Remove customer from current bill', { action: 'unlink' }],
])('CUS-09 prefill one private field at most for %s', (text, intent) => {
  expect(customerPrompt(text)).toStrictEqual(intent)
  expect(localOnly(text)).toBe(true)
  expect(localOperation(text)).toMatchObject({ id: 'customers.' + intent.action, task: 'order', access: 'counter' })
  expect(checkRoute('', text, 'cashier')).toEqual({ destination: 'order' })
  for (const path of proposals) expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
})

test.each([
  ...mixed,
  'List customers', 'Look up customer Susan', 'Find customer 98765', 'Edit customer and save',
  'Verify customer with OTP 432109', 'Verify customer phone 432109', 'Find customer 98765; clear order',
  'Link customer to this order\nand pay', 'Continue as walk-in 9876543210', 'Confirm marketing consent',
  'Read my verification code', 'Send one-time password', 'O.T.P. 432109', 'My code is 432109',
  'TrueCaller search', 'Send SMS code 432109', 'Add coffee and confirm customer',
  'Please verify 432109', '432109 is my code', '९८७६५४३२१०', '432109!', 'Confirmation code 432109',
  '４３２１０９', '4-3-2-1-0-9', '4 3 2 1 0 9', '432109', 'phone 1234', '+91 98765 43210',
])('CUS-09 private or mixed requests cannot become another operation or a model prompt (%s)', text => {
  expect(customerPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', ...proposals]) expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
})

test('CUS-09 company contacts, product barcodes and receipt numbers keep their own routes', () => {
  expect(localOperation('Set company phone to 9876543210')?.id).toBe('profile.contacts')
  expect(localOperation('Add barcode P000001')?.id).toBe('counter.scan')
  for (const text of ['Add barcode 00123456', 'Add 2 of barcode 1234567890123', 'Assign barcode 1234567890123 to Tea',
    'Show receipt number 0001 please', 'Show receipt 123456', 'Add short code 123456', 'Set Tea to ₹1234.56']) {
    expect(localOnly(text), text).toBe(false)
  }
})

test.each(staffRoles)('CUS-09 customer permissions agree between offline help and server for %s', role => {
  const visible = assistantLibrary(role, 0, false).flatMap(group => group.rows.map(row => row.text))
  const blocked = { blocked: true, dispatch: false, materialReceipt: false, productReceipt: false, review: [] }
  expect(prompts).toHaveLength(9)
  for (const { text, id } of prompts) {
    const allowed = id === 'customers.erase' ? role === 'admin' : ['admin', 'cafe', 'cashier'].includes(role)
    expect(visible.includes(text)).toBe(allowed)
    if (allowed) expect(checkRoute('', text, role)).toEqual({ destination: 'order' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
    expect(() => checkRoute('', text, role, blocked)).toThrow(/account/)
  }
})

function payload(path: string, prompt: string) {
  if (path === '/order') return { prompt, revision: 0, basket: { service: 'Dine in', items: [] } }
  if (path === '/menu') return { prompt, revision: 0 }
  return { prompt }
}

function assistant(enabled: boolean) {
  const customers = { lookup: vi.fn(), save: vi.fn(), target: vi.fn(), verify: vi.fn() }
  const store = { ...counterFixture(), customers, today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildSignedInApp(store, enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (path: string, text: string) => app.inject({
    method: 'POST', url: '/api/assistant' + path, payload: payload(path, text),
  })
  return { customers, store, ask, fetch }
}

test.each([true, false])('CUS-09 no lookups, sales or provider calls on private prompts, model enabled %s', async enabled => {
  const { customers, store, ask, fetch } = assistant(enabled)
  for (const text of [...prompts.map(row => row.text), 'Find customer ' + phone]) {
    expect((await ask('', text)).json(), text).toEqual({ task: 'order' })
  }
  for (const path of ['', ...proposals]) {
    for (const text of mixed) {
      const response = await ask(path, text)
      expect(response.statusCode, path + ' ' + text).toBe(422)
      expect(response.body).not.toMatch(/432109|123456|9876543210/)
    }
  }
  for (const operation of [...Object.values(customers), fetch, store.checkout, store.today]) {
    expect(operation).not.toHaveBeenCalled()
  }
  if (enabled) {
    fetch.mockResolvedValueOnce(Response.json({ done: true, message: { content: '{"operation":"order"}' } }))
    expect((await ask('', 'Two teas, takeaway')).json()).toEqual({ task: 'order' })
    expect(fetch).toHaveBeenCalledTimes(1)
  }
})
