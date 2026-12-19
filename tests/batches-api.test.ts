import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { counterFixture } from './menu-fixture'

const prompt = 'Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details'
const ask = { method: 'POST', url: '/api/assistant/batch', payload: { prompt } } as const
const today = '2026-12-29'
const book = { today, plans: [] }
const recipe = { productId: 'bread', revision: 2, yieldUnits: 5, ingredients: [{ id: 'flour', name: 'Flour', grams: 500 }] }
const suggestion = { productId: 'bread', menuRevision: 0, recipeRevision: 2, manufactured: today, quantity: 10, days: 7 }
const input = { operationId: randomUUID(), ...suggestion }
const plan = {
  ...input, number: 1, name: 'Sourdough Loaf', yieldUnits: 5, recipeRuns: 2, ingredients: recipe.ingredients, expiry: '2027-01-05',
}
const save = { method: 'PUT', url: '/api/batches', payload: input } as const

function counter() {
  const settings = { read: async () => ({}), write: vi.fn() }
  const store = { ...counterFixture(), settings, today: vi.fn(), checkout: vi.fn() }
  store.recipes.list.mockResolvedValue([recipe])
  store.batches.day.mockReturnValue(today)
  store.batches.read.mockResolvedValue(book)
  store.batches.save.mockResolvedValue(plan)
  const app = buildApp(store, { baseUrl: 'http://localhost:4000', model: 'default', catalog: 'info' })
  onTestFinished(async () => {
    await app.close()
    expect(store.checkout).not.toHaveBeenCalled()
    expect(store.today).not.toHaveBeenCalled()
    expect(store.recipes.save).not.toHaveBeenCalled()
  })
  const message = { content: JSON.stringify({ product: 'bread', quantity: 10, days: 7 }) }
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] })))
  return { app, store }
}

afterEach(() => vi.unstubAllGlobals())

it('proposes one plan from server time and current recipe, then saves only after approval', async () => {
  const { app, store } = counter()
  expect((await app.inject('/api/batches')).json()).toEqual(book)
  expect((await app.inject(ask)).json()).toEqual(suggestion)
  expect(store.batches.save).not.toHaveBeenCalled()
  expect((await app.inject(save)).json()).toEqual(plan)
  expect(store.batches.save).toHaveBeenCalledExactlyOnceWith(input)
})

it.each([undefined, 6, 12])('rejects an AI proposal of 10 loaves against a recipe yield of %s', async yieldUnits => {
  const { app, store } = counter()
  store.recipes.list.mockResolvedValue([{ ...recipe, yieldUnits }])
  expect((await app.inject(ask)).statusCode).toBe(400)
  expect(store.batches.save).not.toHaveBeenCalled()
})

it('rejects products without a recipe', async () => {
  const { app, store } = counter()
  store.recipes.list.mockResolvedValue([])
  expect((await app.inject(ask)).statusCode).toBe(400)
  expect(store.batches.save).not.toHaveBeenCalled()
})

it.each(['recipe', 'midnight', 'menu'])('detects a change during inference at %s', async reason => {
  const { app, store } = counter()
  if (reason === 'recipe') store.recipes.list.mockResolvedValueOnce([recipe]).mockResolvedValueOnce([{ ...recipe, revision: 3 }])
  if (reason === 'midnight') store.batches.day.mockReturnValueOnce(today).mockReturnValueOnce('2026-12-30')
  if (reason === 'menu') {
    const menu = await store.menu.read()
    vi.spyOn(store.menu, 'read').mockResolvedValueOnce(menu).mockResolvedValueOnce({ ...menu, revision: 1 })
  }
  expect((await app.inject(ask)).statusCode).toBe(409)
  expect(store.batches.save).not.toHaveBeenCalled()
})

it('rejects external writes, expired input shapes and client-supplied snapshots', async () => {
  const { app, store } = counter()
  for (const payload of [suggestion, plan, { ...input, days: 0 }, { ...input, quantity: 1.5 }, { ...input, expiry: '2028-01-01' }]) {
    expect((await app.inject({ ...save, payload })).statusCode).toBe(400)
  }
  expect((await app.inject({ ...save, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
  expect(store.batches.save).not.toHaveBeenCalled()
})

it('validates the ready time and writes only through the production endpoint', async () => {
  const { app, store } = counter()
  const schedule = { method: 'PUT', url: '/api/batches/1/production' } as const
  store.batches.schedule.mockResolvedValue(plan)
  const expectedReadyAt = '2026-12-29T16:30+05:30'
  const payload = { expectedReadyAt, revision: 0 }
  const result = await app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt: 'Start batch #1, ready 2026-12-29 16:30 IST' } })
  expect(result.json()).toEqual({ task: 'batch' })
  expect((await app.inject({ ...schedule, payload: { ...payload, revision: -1 } })).statusCode).toBe(400)
  expect(store.batches.schedule).not.toHaveBeenCalled()
  expect((await app.inject({ ...schedule, payload })).json()).toEqual(plan)
  expect(store.batches.schedule).toHaveBeenCalledExactlyOnceWith(1, payload, 'fixture-owner')
})
