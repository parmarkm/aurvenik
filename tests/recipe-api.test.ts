import { randomUUID } from 'node:crypto'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { counterFixture } from './menu-fixture'

const prompt = 'Change pineapple cake recipe, change egg qty from 250g to 300g'
const ask = { method: 'POST', url: '/api/assistant/recipe', payload: { prompt } } as const
const recipe = { productId: 'pineapple', revision: 1, ingredients: [{ id: 'egg', name: 'Egg', grams: 250 }] }
const change = { action: 'set', ingredientId: 'egg', expectedGrams: 250, grams: 300 }
const proposal = { productId: 'pineapple', menuRevision: 0, revision: 1, change }
const edit = { operationId: randomUUID(), ...proposal }
const save = { method: 'PUT', url: '/api/recipes', payload: edit } as const
const settings = { read: async () => ({}), write: vi.fn() }

function counter() {
  const store = { ...counterFixture(), settings, today: vi.fn(), checkout: vi.fn() }
  store.recipes.list.mockResolvedValue([recipe])
  const app = buildApp(store, { baseUrl: 'http://localhost:4000', model: 'default', catalog: 'info' })
  onTestFinished(async () => {
    await app.close()
    expect(store.checkout).not.toHaveBeenCalled()
    expect(store.menu.save).not.toHaveBeenCalled()
  })
  const response = { action: 'set', product: 'Pineapple Cake', ingredient: 'Egg', expectedGrams: 250, grams: 300 }
  const message = { content: JSON.stringify(response) }
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] })))
  return { app, recipes: store.recipes }
}

afterEach(() => vi.unstubAllGlobals())

it('looks up ingredient IDs locally and writes only on explicit approval', async () => {
  const { app, recipes } = counter()
  expect((await app.inject('/api/recipes')).json()).toEqual([recipe])
  expect((await app.inject(ask)).json()).toEqual(proposal)
  expect(recipes.save).not.toHaveBeenCalled()
  const next = { ...recipe, revision: 2, ingredients: [{ ...recipe.ingredients[0], grams: 300 }] }
  recipes.save.mockResolvedValue(next)
  expect((await app.inject(save)).json()).toEqual(next)
  expect(recipes.save).toHaveBeenCalledExactlyOnceWith(edit)
})

it('rejects a review when the underlying recipe changes during inference', async () => {
  const { app, recipes } = counter()
  recipes.list.mockResolvedValueOnce([recipe]).mockResolvedValueOnce([{ ...recipe, revision: 2 }])
  expect((await app.inject(ask)).statusCode).toBe(409)
  expect(recipes.save).not.toHaveBeenCalled()
})

it('checks the write envelope before attempting to store any revision', async () => {
  const { app, recipes } = counter()
  for (const payload of [proposal, { ...edit, price: 20 }, { ...edit, change: { ...change, grams: -1 } }]) {
    expect((await app.inject({ ...save, payload })).statusCode).toBe(400)
  }
  expect((await app.inject({ ...save, headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403)
  expect(recipes.save).not.toHaveBeenCalled()
})

it('reviews packaging locally and keeps other materials when updating a line', async () => {
  const { app, recipes } = counter()
  const box = { name: 'Cake box', units: 1 }
  const label = { name: 'Label', units: 1 }
  recipes.list.mockResolvedValue([{ ...recipe, packaging: [box, label] }])
  function reviewPackaging(prompt: string) {
    return app.inject({ ...ask, payload: { prompt } })
  }
  const update = await reviewPackaging('Set packaging for Pineapple Cake to 2 label per unit')
  expect(update.json()).toEqual({ ...proposal, change: { action: 'packaging', packaging: [box, { ...label, units: 2 }] } })
  const remove = await reviewPackaging('Remove Label from packaging for Pineapple Cake')
  expect(remove.json()).toEqual({ ...proposal, change: { action: 'packaging', packaging: [box] } })
  const clear = await reviewPackaging('Remove packaging for Pineapple Cake')
  expect(clear.json()).toEqual({ ...proposal, change: { action: 'packaging', packaging: [] } })
  expect((await reviewPackaging('Remove Unknown from packaging for Pineapple Cake')).statusCode).toBe(400)
  expect((await reviewPackaging('Set packaging for Pineapple Cake to 0 Cake box per unit')).statusCode).toBe(400)
  expect(fetch).not.toHaveBeenCalled()
  expect(recipes.save).not.toHaveBeenCalled()
})
