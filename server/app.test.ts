import { reviewed, stockCoffee } from '../tests/cleared-sale'
import { counterFixture } from '../tests/menu-fixture'
import { practiceOrder, reservePracticeOrder } from '../tests/reservation-fixture'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp as buildApp } from '../tests/fixture-app'
import { openStore } from './store'

const sale = practiceOrder('Dine in')
const checkout = { method: 'POST', url: '/api/checkout', payload: sale } as const
const ask = { method: 'POST', url: '/api/assistant', payload: { prompt: 'Sales today?' } } as const
const figures = { day: '2026-12-12', count: 1, total: 18000 }

afterEach(() => vi.unstubAllGlobals())

test('with no model, cash checkout succeeds, retries return one receipt and changes conflict', async () => {
  const store = await openStore(undefined, () => new Date('2026-12-12T06:30:00Z'))
  const app = buildApp(store)
  onTestFinished(async () => {
    await app.close()
    await store.close()
  })
  expect((await app.inject('/api/status')).json()).toEqual({ assistant: false })
  expect((await app.inject(ask)).statusCode).toBe(503)
  expect((await app.inject(checkout)).statusCode).toBe(422)
  const { allocation } = await reservePracticeOrder(store, sale)
  await stockCoffee(store, 1)
  const prepared = { ...checkout, payload: await reviewed(store, sale, 'fixture-owner') }
  const first = await app.inject(prepared)
  expect(first.statusCode).toBe(200)
  expect(first.json().batches).toEqual(allocation)
  const retry = await app.inject(prepared)
  expect(retry.statusCode).toBe(200)
  expect(retry.json()).toEqual(first.json())
  const conflict = await app.inject({ ...prepared, payload: { ...prepared.payload, service: 'Takeaway' } })
  expect(conflict.statusCode).toBe(409)
  const summary = await app.inject('/api/sales/today')
  expect(summary.json()).toEqual({ ...figures, sales: [first.json()] })
  expect(summary.headers['cache-control']).toBe('no-store')
})

function mockCounter() {
  const store = {
    ...counterFixture(),
    checkout: vi.fn(), today: vi.fn(async () => ({ ...figures, sales: [] })),
    settings: { read: async () => ({}), write: vi.fn() },
  }
  const app = buildApp(store, { baseUrl: 'http://localhost:11434', model: 'demo' })
  onTestFinished(async () => { await app.close() })
  return { app, store }
}

test('malformed or cross-site requests cannot reach checkout', async () => {
  const { app, store } = mockCounter()
  for (const payload of [
    { ...sale, total: 1 },
    { ...sale, items: [{ productId: 'coffee', quantity: 0 }] },
    { ...sale, items: [...sale.items, ...sale.items] },
    { ...sale, operationId: 'invalid' },
  ]) {
    expect((await app.inject({ ...checkout, payload })).statusCode).toBe(400)
  }
  const headers = { 'sec-fetch-site': 'cross-site' }
  expect((await app.inject({ ...checkout, headers })).statusCode).toBe(403)
  expect(store.checkout).not.toHaveBeenCalled()
})

test('the configured assistant accepts only a question and returns the stored figures', async () => {
  const { app, store } = mockCounter()
  const model = vi.fn(async () => Response.json({
    done: true, message: { content: '{"operation":"sales.today"}' },
  }))
  vi.stubGlobal('fetch', model)
  expect((await app.inject('/api/status')).json()).toEqual({ assistant: true })
  expect((await app.inject({ ...ask, payload: { prompt: ' ' } })).statusCode).toBe(400)
  expect((await app.inject(ask)).json()).toEqual(figures)
  expect(model).toHaveBeenCalledTimes(1)
  expect(store.today).toHaveBeenCalledTimes(1)
  expect(store.checkout).not.toHaveBeenCalled()
})

test('unsupported prompts, model errors and storage failures return safe messages', async () => {
  const { app, store } = mockCounter()
  const model = vi.fn().mockResolvedValueOnce(Response.json({
    done: true, message: { content: '{"operation":"unsupported"}' },
  })).mockRejectedValueOnce(new Error('private model details'))
  vi.stubGlobal('fetch', model)
  expect((await app.inject(ask)).statusCode).toBe(422)
  const unavailable = await app.inject(ask)
  expect(unavailable.statusCode).toBe(503)
  expect(unavailable.body).not.toContain('private')
  expect(store.today).not.toHaveBeenCalled()
  store.today.mockRejectedValueOnce(new Error('private SQL query'))
  const failure = await app.inject('/api/sales/today')
  expect(failure.statusCode).toBe(500)
  expect(failure.json()).toEqual({ message: expect.any(String) })
  expect(failure.body).not.toContain('private')
})

test('a global change request selects a review screen without loading business records', async () => {
  const { app, store } = mockCounter()
  const model = vi.fn(async () => Response.json({
    done: true, message: { content: '{"operation":"order"}' },
  }))
  vi.stubGlobal('fetch', model)
  const response = await app.inject({ ...ask, payload: { prompt: 'Add one sourdough loaf' } })
  expect(response.json()).toEqual({ task: 'order' })
  expect(model).toHaveBeenCalledTimes(1)
  expect(store.checkout).not.toHaveBeenCalled()
  expect(store.today).not.toHaveBeenCalled()
  expect(store.menu.save).not.toHaveBeenCalled()
})
