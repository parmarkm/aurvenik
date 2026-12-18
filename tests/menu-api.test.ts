import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { counterFixture } from './menu-fixture'

const api = { enabled: true, model: 'default', catalog: 'info', baseUrl: 'http://127.0.0.1:4000' } as const
const tart = { name: 'Mango Tart', category: 'Desserts', price: 9550, active: true }
const order = { method: 'POST', url: '/api/assistant/order' } as const
const proposal = { method: 'POST', url: '/api/assistant/menu' } as const
const save = { method: 'PUT', url: '/api/menu' } as const

function counter() {
  const { menu, ...other } = counterFixture()
  const store = { menu, ...other, settings: { read: async () => ({ ai: api }), write: vi.fn() }, checkout: vi.fn(), today: vi.fn() }
  const app = buildApp(store)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => {
    await app.close()
    expect(store.checkout).not.toHaveBeenCalled()
    expect(store.today).not.toHaveBeenCalled()
    expect(store.settings.write).not.toHaveBeenCalled()
  })
  return { app, menu, fetch }
}

afterEach(() => vi.unstubAllGlobals())

it('product suggestions and manual edits share the same explicit write endpoint', async () => {
  const { app, menu, fetch } = counter()
  const intent = { operation: 'create', name: 'Mango Tart', category: 'Desserts', price: '95.50' }
  const message = { content: JSON.stringify(intent) }
  fetch.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  const prompt = 'Add Mango Tart in Desserts for ₹95.50'
  const response = await app.inject({ ...proposal, payload: { prompt, revision: 0 } })
  expect(response.json()).toEqual(tart)
  expect(menu.save).not.toHaveBeenCalled()
  const payload = { operationId: crypto.randomUUID(), revision: 0, product: response.json() }
  const snapshot = { revision: 1, products: [{ ...tart, id: 'tart' }] }
  menu.save.mockResolvedValueOnce(snapshot)
  expect((await app.inject({ ...save, payload })).json()).toEqual(snapshot)
  expect(menu.save).toHaveBeenCalledExactlyOnceWith(payload)
})

it('only items available in the current menu can be ordered by name', async () => {
  const { app, menu, fetch } = counter()
  menu.read = async () => ({ revision: 4, products: [{ ...tart, id: 'tart' }] })
  const basket = { service: 'Dine in', items: [] }
  const prompt = 'One Mango Tart'
  const stale = { prompt, basket, revision: 3 }
  expect((await app.inject({ ...order, payload: stale })).statusCode).toBe(409)
  expect(fetch).not.toHaveBeenCalled()
  const changes = [{ action: 'add', name: 'Mango Tart', quantity: 1 }]
  const message = { content: JSON.stringify({ operation: 'edit', changes }) }
  fetch.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  const result = await app.inject({ ...order, payload: { ...stale, revision: 4 } })
  expect(result.json()).toEqual({ service: basket.service, items: [{ productId: 'tart', quantity: 1 }] })
  expect(menu.save).not.toHaveBeenCalled()
})

it('rejects cross-site, malformed and stale requests before writing or calling the model', async () => {
  const { app, menu, fetch } = counter()
  const payload = { operationId: crypto.randomUUID(), revision: 0, product: tart }
  expect((await app.inject({ ...save, payload, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
  expect((await app.inject({ ...save, payload: { ...payload, price: 1 } })).statusCode).toBe(400)
  const prompt = 'Archive Cappuccino'
  expect((await app.inject({ ...proposal, payload: { prompt, revision: 1 } })).statusCode).toBe(409)
  expect(fetch).not.toHaveBeenCalled()
  expect(menu.save).not.toHaveBeenCalled()
})

it('rejects a draft when a menu change overtakes a slow assistant request', async () => {
  const { app, menu, fetch } = counter()
  const old = await menu.read()
  let revision = 0
  menu.read = async () => ({ ...old, revision: revision++ })
  const changes = [{ action: 'add', name: 'Cappuccino', quantity: 1 }]
  const message = { content: JSON.stringify({ operation: 'edit', changes }) }
  fetch.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  const payload = { prompt: 'One Cappuccino', basket: { service: 'Takeaway', items: [] }, revision: 0 }
  expect((await app.inject({ ...order, payload })).statusCode).toBe(409)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(menu.save).not.toHaveBeenCalled()
})
