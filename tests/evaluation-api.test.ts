import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { counterFixture } from './menu-fixture'

const run = { method: 'POST', url: '/api/assistant/check' } as const
afterEach(() => vi.unstubAllGlobals())

function counter(enabled: boolean) {
  const fixture = counterFixture()
  const menu = { read: vi.fn(), save: vi.fn() }
  const store = { ...fixture, menu, today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const config = { baseUrl: 'http://localhost:4000', model: 'default', catalog: 'info' } as const
  const app = buildApp(store, enabled ? config : undefined)
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  onTestFinished(async () => {
    await app.close()
    for (const method of [store.today, store.checkout, store.settings.write, ...Object.values(menu),
      ...Object.values(store.recipes), ...Object.values(store.holds), ...Object.values(store.batches)]) {
      expect(method).not.toHaveBeenCalled()
    }
  })
  return { app, request }
}

it('uses isolated figures and accepts only a named example', async () => {
  const { app, request } = counter(true)
  for (const payload of [{ id: 'unknown' }, { id: 'sales', prompt: 'User supplied' }]) {
    expect((await app.inject({ ...run, payload })).statusCode).toBe(400)
  }
  expect(request).not.toHaveBeenCalled()
  const message = { content: JSON.stringify({ operation: 'sales.today' }) }
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  const result = await app.inject({ ...run, payload: { id: 'sales' } })
  expect(result.json()).toEqual({ id: 'sales', passed: true, detail: '1 completed sale · ₹180' })
  expect(request).toHaveBeenCalledTimes(2)
})

it('does not contact the API with AI disabled', async () => {
  const { app, request } = counter(false)
  expect((await app.inject({ ...run, payload: { id: 'order' } })).statusCode).toBe(503)
  expect(request).not.toHaveBeenCalled()
})

it.each([
  ['kitchen', { action: 'ticket', label: 'Table 4' }],
  ['routing', { operation: 'order' }],
  ['barcode', { operation: 'assign-barcode', name: 'Cappuccino', barcode: '00123456' }],
  ['batch', { product: 'bread', quantity: 10, days: 7 }],
] as const)('tests %s without reading or writing the counter’s business records', async (id, reply) => {
  const { app, request } = counter(true)
  const message = { content: JSON.stringify(reply) }
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  const result = await app.inject({ ...run, payload: { id } })
  expect(result.json()).toMatchObject({ id, passed: true })
  expect(request).toHaveBeenCalledTimes(2)
})
