import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { proposeOrder } from '../server/assistant/order'
import { BasketError, type Basket } from '../shared/basket'
import { catalog } from '../shared/catalog'
import type { ModelConfig } from '../shared/settings'

const config: ModelConfig = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info' }
const fetchApi = vi.fn<typeof fetch>()
const empty: Basket = { service: 'Dine in', items: [] }
const filled: Basket = {
  service: 'Takeaway',
  items: [{ productId: 'coffee', quantity: 2 }, { productId: 'bread', quantity: 1 }],
}
const coffee = { action: 'add', name: 'cappuccino', quantity: 2 }
const edit = { operation: 'edit', changes: [coffee] }

beforeEach(() => {
  vi.stubGlobal('fetch', fetchApi)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function discovery() {
  fetchApi.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'other' }, { model_name: 'default' }] }))
}

function answer(intent: unknown) {
  discovery()
  const content = typeof intent === 'string' ? intent : JSON.stringify(intent)
  fetchApi.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }))
}

function propose(prompt: string, basket = empty) {
  return proposeOrder(prompt, basket, catalog, config)
}

it('proposes the same takeaway draft as the manual checkout without changing the original', async () => {
  const bread = { action: 'add', name: 'Sourdough Loaf', quantity: 1 }
  answer({ operation: 'edit', changes: [coffee, bread], service: 'Takeaway' })
  await expect(propose('Two cappuccinos and one sourdough loaf, takeaway.')).resolves.toEqual(filled)
  expect(empty).toEqual({ service: 'Dine in', items: [] })
})

it('resolves edits locally and keeps basket contents, prices and the key out of the default model input', async () => {
  const prompt = 'Make that one cappuccino.'
  answer({ operation: 'edit', changes: [{ action: 'set', name: 'cappuccino', quantity: 1 }] })
  const result = await proposeOrder(prompt, filled, catalog, { ...config, requiresKey: true }, 'test-key')
  expect(result).toEqual({ ...filled, items: [{ productId: 'coffee', quantity: 1 }, filled.items[1]] })
  expect(filled.items[0].quantity).toBe(2)
  const [, init] = fetchApi.mock.calls[1]
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-key')
  const body = JSON.parse(String(init?.body))
  expect(body.model).toBe('default')
  expect(body.messages).toEqual([
    { role: 'system', content: expect.any(String) }, { role: 'user', content: prompt },
  ])
  expect(init?.body).not.toMatch(/bread|sourdough|12000|6000|pineapple|test-key/i)
})

it('allows separate service, removal and explicit clear proposals', async () => {
  answer({ operation: 'edit', changes: [], service: 'Dine in' })
  await expect(propose('Change to dine-in', filled)).resolves.toEqual({ ...filled, service: 'Dine in' })
  answer({ operation: 'edit', changes: [{ action: 'remove', name: 'bread' }] })
  await expect(propose('Remove the bread', filled)).resolves.toEqual({ ...filled, items: [filled.items[0]] })
  answer({ operation: 'clear' })
  await expect(propose('Please clear the order!', filled)).resolves.toEqual({ ...filled, items: [] })
})

it.each(['Add one cake and take payment', 'Two cappuccinos, mark paid', 'Charge ₹200', 'Checkout'])(
  'blocks payment instructions before sending %s to the API',
  async prompt => {
    await expect(propose(prompt)).rejects.toThrow(BasketError)
    expect(fetchApi).not.toHaveBeenCalled()
  },
)

it.each([
  { ...edit, price: 0 },
  { ...edit, payment: 'cash' },
  { ...edit, changes: [{ ...coffee, price: 0 }] },
  { ...edit, changes: [{ ...coffee, quantity: 100 }] },
  { ...edit, changes: [{ ...coffee, quantity: 1.5 }] },
  { ...edit, changes: [{ ...coffee, name: 'Pineapple cake' }] },
  { ...edit, service: 'Takeaway' },
  { operation: 'unsupported' },
  { operation: 'clear' },
  { operation: 'checkout' },
])('rejects unsafe or invented proposals %# even if the API returns them', async intent => {
  answer(intent)
  await expect(propose('Add two cappuccinos', filled)).rejects.toThrow(BasketError)
})

it('does not let the model choose a specific cake when the cashier only said cake', async () => {
  answer({ operation: 'edit', changes: [{ action: 'add', name: 'pineapple cake', quantity: 1 }] })
  await expect(propose('One cake')).rejects.toThrow(/which/i)
})

it('protects the API when the key is missing', async () => {
  await expect(proposeOrder('Add tea', empty, catalog, { ...config, requiresKey: true }))
    .rejects.toMatchObject({ kind: 'auth' })
  expect(fetchApi).not.toHaveBeenCalled()
})

it('does not echo malformed model output', async () => {
  answer('private backend output')
  await expect(propose('Add bread')).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining('private'),
  })
})

it('leaves the draft alone and does not retry a timed-out model', async () => {
  const original = structuredClone(filled)
  discovery()
  fetchApi.mockRejectedValueOnce(new DOMException('private backend detail', 'TimeoutError'))
  await expect(propose('Clear the order', filled)).rejects.toMatchObject({
    kind: 'unavailable', message: expect.stringContaining('timed out'),
  })
  expect(fetchApi).toHaveBeenCalledTimes(2)
  expect(filled).toEqual(original)
})
