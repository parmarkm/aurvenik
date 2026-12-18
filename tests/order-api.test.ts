import { counterFixture } from '../tests/menu-fixture'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'

const baseUrl = 'http://127.0.0.1:4000'
const ai = { enabled: true, model: 'default', catalog: 'info', requiresKey: true, baseUrl } as const
const basket = { service: 'Dine in', items: [{ productId: 'coffee', quantity: 2 }] }
const draft = { method: 'POST', url: '/api/assistant/order' } as const
const payload = { prompt: 'Make that one cappuccino.', basket }

function counter(enabled = true) {
  const store = {
    ...counterFixture(),
    settings: { read: async () => ({ ai: { ...ai, enabled } }), write: vi.fn() },
    checkout: vi.fn(), today: vi.fn(),
  }
  const key = { read: vi.fn(async () => 'demo-key'), save: vi.fn() }
  const app = buildApp(store, undefined, key)
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  onTestFinished(async () => {
    await app.close()
    expect(store.checkout).not.toHaveBeenCalled()
    expect(store.today).not.toHaveBeenCalled()
    expect(store.settings.write).not.toHaveBeenCalled()
    expect(key.save).not.toHaveBeenCalled()
  })
  return { app, key, request }
}

afterEach(() => vi.unstubAllGlobals())

function model(intent: unknown) {
  const { app, request, key } = counter()
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
  const message = { content: JSON.stringify(intent) }
  request.mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  return { app, request, key }
}

it('uses the configured credential and returns only a draft without reading or writing sales', async () => {
  const changes = [{ action: 'set', name: 'cappuccino', quantity: 1 }]
  const { app, key, request } = model({ operation: 'edit', changes })
  const response = await app.inject({ ...draft, payload })
  expect(response.statusCode).toBe(200)
  expect(response.headers['cache-control']).toBe('no-store')
  expect(response.json()).toEqual({ service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
  expect(key.read).toHaveBeenCalledWith(baseUrl)
  expect(new Headers(request.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer demo-key')
})

it('asks for a choice of cakes without modifying the existing order', async () => {
  const changes = [{ action: 'add', name: 'cake', quantity: 1 }]
  const { app } = model({ operation: 'edit', changes })
  const response = await app.inject({ ...draft, payload: { prompt: 'One cake', basket } })
  expect(response.statusCode).toBe(422)
  expect(response.json().message).toMatch(/Which cake.*Chocolate Cake.*Pineapple Cake/i)
})

it('rejects changed prices, payment fields, malformed quantities and cross-site edits before API access', async () => {
  const { app, key, request } = counter()
  for (const invalid of [
    { ...payload, prompt: ' ' },
    { ...payload, payment: 'cash' },
    { ...payload, basket: { ...basket, price: 0 } },
    { ...payload, basket: { ...basket, items: [{ productId: 'coffee', quantity: -1 }] } },
  ]) {
    expect((await app.inject({ ...draft, payload: invalid })).statusCode).toBe(400)
  }
  const headers = { 'sec-fetch-site': 'cross-site' }
  expect((await app.inject({ ...draft, payload, headers })).statusCode).toBe(403)
  expect(key.read).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})

it('never contacts the AI service or reads credentials while disabled', async () => {
  const { app, key, request } = counter(false)
  expect((await app.inject({ ...draft, payload })).statusCode).toBe(503)
  expect(key.read).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})
