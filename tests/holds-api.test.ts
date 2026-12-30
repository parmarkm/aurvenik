import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { HoldError } from '../shared/holds'
import { counterFixture } from './menu-fixture'

const label = 'Table 4'
const payload = {
  label, operationId: randomUUID(), menuRevision: 0, service: 'Dine in',
  items: [{ productId: 'bread', quantity: 2 }],
}
const save = { method: 'POST', url: '/api/holds', payload } as const
const discard = { method: 'POST', url: '/api/holds/discard', payload: { operationId: payload.operationId } } as const

function testCounter() {
  const store = { ...counterFixture(), today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildApp(store, { baseUrl: 'http://localhost:4000', model: 'default', catalog: 'info' })
  onTestFinished(async () => {
    await app.close()
    expect(store.today).not.toHaveBeenCalled()
    expect(store.checkout).not.toHaveBeenCalled()
  })
  return { app, holds: store.holds }
}

afterEach(() => vi.unstubAllGlobals())

it('holding or discarding a basket does not touch paid sales', async () => {
  const { app, holds } = testCounter()
  const stored = { ...payload, createdAt: '2026-12-13T01:00:00Z' }
  holds.hold.mockResolvedValue(stored)
  holds.list.mockResolvedValue([stored])
  holds.discard.mockResolvedValue(discard.payload)
  expect((await app.inject(save)).json()).toEqual(stored)
  expect(holds.hold).toHaveBeenCalledExactlyOnceWith(payload, 'fixture-owner')
  expect((await app.inject('/api/holds')).json()).toEqual([stored])
  expect((await app.inject(discard)).json()).toEqual(discard.payload)
  expect(holds.discard).toHaveBeenCalledExactlyOnceWith(payload.operationId)
})

it('rejects extra fields, cross-site writes and already closed orders', async () => {
  const { app, holds } = testCounter()
  expect((await app.inject({ ...save, payload: { ...payload, total: 100 } })).statusCode).toBe(400)
  expect((await app.inject({ ...discard, payload })).statusCode).toBe(400)
  expect((await app.inject({ ...discard, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
  expect(holds.hold).not.toHaveBeenCalled()
  expect(holds.discard).not.toHaveBeenCalled()
  holds.discard.mockRejectedValueOnce(new HoldError('Already paid.', 409))
  const conflict = await app.inject(discard)
  expect(conflict.statusCode).toBe(409)
  expect(conflict.json().message).toBe('Already paid.')
})

it('an AI discard request only previews the action and label', async () => {
  const { app, holds } = testCounter()
  const action = { action: 'discard', label }
  const message = { content: JSON.stringify(action) }
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] })))
  const result = await app.inject({
    method: 'POST', url: '/api/assistant/hold', payload: { prompt: 'Discard Table 4' },
  })
  expect(result.json()).toEqual(action)
  expect(holds.hold).not.toHaveBeenCalled()
  expect(holds.discard).not.toHaveBeenCalled()
})

it('reserving or releasing a held payment requires two valid IDs and no basket fields', async () => {
  const { app, holds } = testCounter()
  const ids = { operationId: payload.operationId, claimId: randomUUID() }
  for (const action of ['claim', 'release'] as const) {
    const request = { method: 'POST', url: '/api/holds/' + action, payload: ids } as const
    const result = action === 'claim' ? { seconds: 120 } : { released: true }
    holds[action].mockResolvedValue(result)
    for (const malformed of [discard.payload, { ...ids, items: payload.items }, { ...ids, claimId: 'bad' }]) {
      expect((await app.inject({ ...request, payload: malformed })).statusCode).toBe(400)
    }
    expect((await app.inject({ ...request, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
    expect((await app.inject(request)).json()).toEqual(result)
    if (action === 'claim') expect(holds.claim).toHaveBeenCalledExactlyOnceWith(ids, 'fixture-owner')
    else expect(holds.release).toHaveBeenCalledExactlyOnceWith(ids)
  }
  expect((await app.inject({ ...save, payload: { ...payload, ...ids } })).statusCode).toBe(400)
  expect(holds.hold).not.toHaveBeenCalled()
  expect(holds.discard).not.toHaveBeenCalled()
})

it('returns the active kitchen ticket without changing or completing the saved hold', async () => {
  const { app, holds } = testCounter()
  const ticket = {
    number: 1, label, service: payload.service, createdAt: '2026-12-13T07:40:00Z',
    lines: [{ name: 'Sourdough Loaf', quantity: 2 }],
  }
  const url = '/api/holds/' + payload.operationId + '/ticket'
  holds.ticket.mockResolvedValueOnce(ticket)
  expect((await app.inject('/api/holds/not-an-id/ticket')).statusCode).toBe(400)
  const result = await app.inject(url)
  expect(result.json()).toEqual(ticket)
  expect(result.headers['cache-control']).toBe('no-store')
  expect(holds.ticket).toHaveBeenCalledExactlyOnceWith(payload.operationId)
  holds.ticket.mockRejectedValueOnce(new HoldError('Already closed.', 409))
  expect((await app.inject(url)).statusCode).toBe(409)
  expect(holds.hold).not.toHaveBeenCalled()
  expect(holds.discard).not.toHaveBeenCalled()
})

it('routes only strict same-origin kitchen changes using the signed-in operator', async () => {
  const base = counterFixture()
  const amend = vi.fn().mockResolvedValue({ ...payload, revision: 1 })
  const store = { ...base, holds: { ...base.holds, amend }, today: vi.fn(), checkout: vi.fn(),
    settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildApp(store)
  onTestFinished(async () => { await app.close() })
  const input = { operationId: randomUUID(), orderId: payload.operationId, expectedRevision: 0, productId: 'bread', quantity: 1 }
  const request = { method: 'POST', url: '/api/holds/amend', payload: input } as const
  expect((await app.inject({ ...request, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
  for (const invalid of [{ actor: 'owner' }, { quantity: 0 }, { expectedRevision: -1 }, { label: 'other' }]) {
    expect((await app.inject({ ...request, payload: { ...input, ...invalid } })).statusCode).toBe(400)
  }
  expect(amend).not.toHaveBeenCalled()
  expect((await app.inject(request)).json()).toMatchObject({ revision: 1 })
  expect(amend).toHaveBeenCalledExactlyOnceWith(input, 'fixture-owner')
  expect(store.checkout).not.toHaveBeenCalled()
})
