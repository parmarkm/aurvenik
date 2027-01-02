import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOperation } from '../../shared/operations'
import { pickupIntent, requiredGrant } from '../../shared/preorders/requests'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const read = 'Can I hand over pre-order 12?'
const review = 'Record handover for pre-order B12'

test('OB-02E · the read and recording review share the same scoped pickup lookup', () => {
  expect(localOperation(read)).toMatchObject({ id: 'pickups.pickup', policy: 'read' })
  expect(localOperation(review)).toMatchObject({ id: 'pickups.handover', policy: 'review' })
  for (const text of [read, review, 'Record handover for pre-order 12.']) {
    expect(pickupIntent(text)).toMatchObject({ action: 'pickup', reference: 12 })
    expect(requiredGrant(text)).toEqual(['pickup'])
  }
})

test.each([
  'Record handover', 'Record handover for pre-order B0', 'Record handover for pre-order 123456789',
  'Record handover for pre-order B12 and B13', 'Confirm handover for B12', 'Record handover for B12 then pay',
  'Record hand-over for Fictional Patron', 'Record hand\u200bover for Fictional Patron',
])('OB-02E · incomplete, combined or private requests stay local · %s', text => {
  expect(pickupIntent(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  for (const path of ['', '/order', '/menu', '/hold', '/recipe', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('OB-02E · even with a provider configured the prompt only opens the authorized screen', async () => {
  const provider = vi.fn()
  const access = vi.fn()
  const preorderSettings = { access, save: vi.fn(), review: vi.fn(), read: vi.fn() }
  const pickups = { handover: vi.fn(), lookup: vi.fn(), save: vi.fn(), review: vi.fn(), read: vi.fn() }
  const settings = { read: async () => ({}), write: vi.fn() }
  const store = { ...counterFixture(), pickups, preorderSettings, checkout: vi.fn(), today: vi.fn(), settings }
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  vi.stubGlobal('fetch', provider)
  const ask = () => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt: review } })
  access.mockResolvedValue({ actions: ['pickup'] })
  expect((await ask()).json()).toEqual({ task: 'sales' })
  access.mockResolvedValue({ actions: ['fulfil'] })
  expect((await ask()).statusCode).toBe(403)
  access.mockResolvedValue(null)
  expect((await ask()).statusCode).toBe(403)
  for (const call of [provider, ...Object.values(pickups), store.checkout]) expect(call).not.toHaveBeenCalled()
})
