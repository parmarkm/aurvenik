import { afterEach, expect, it, vi } from 'vitest'
import { proposeBatch } from '../server/assistant/batch'
import { catalog } from '../shared/catalog'
import { BatchError } from '../shared/batches'

const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info', requiresKey: true } as const
const key = 'private-test-key'
const products = catalog.map(item => ({ ...item, active: true }))
const menu = { revision: 12, products }
const prompt = 'Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details'
const intent = { product: 'bread', quantity: 10, days: 7 }
const plan = { productId: 'bread', quantity: 10, days: 7 }

function connection() {
  const request = vi.fn<typeof fetch>()
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
  vi.stubGlobal('fetch', request)
  return request
}

function model(reply: object | string = intent) {
  const message = { content: typeof reply === 'string' ? reply : JSON.stringify(reply) }
  return connection().mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
}

afterEach(() => vi.unstubAllGlobals())

it.each([prompt, prompt.replace('ingredients', 'ingredetns')])('previews only the user’s batch plan %#', async text => {
  const original = structuredClone(menu)
  const request = model()
  await expect(proposeBatch(text, menu, config, key)).resolves.toStrictEqual(plan)
  expect(menu).toStrictEqual(original)
  expect(request).toHaveBeenCalledTimes(2)
  const [, chat] = request.mock.calls[1]
  expect(new Headers(chat?.headers).get('Authorization')).toBe('Bearer ' + key)
  expect(JSON.parse(String(chat?.body))).toMatchObject({
    model: 'default', messages: [{ role: 'system' }, { role: 'user', content: text }],
  })
  expect(chat?.body).not.toMatch(/Sourdough|Cappuccino|6000|private-test-key|revision/)
})

it('permits the full menu name and whole expiry in days', async () => {
  model({ ...intent, product: 'Sourdough Loaf' })
  const text = 'Plan 10 Sourdough Loaf packets, made today, expires in 7 days'
  await expect(proposeBatch(text, menu, config, key)).resolves.toStrictEqual(plan)
})

it('accepts packaging words copied literally without making them a different item', async () => {
  model({ ...intent, product: 'bread packets' })
  await expect(proposeBatch(prompt, menu, config, key)).resolves.toStrictEqual(plan)
})

it.each([[1, 1], [999, 365]])('checks quantity %i and day %i boundaries independently', async (quantity, days) => {
  const name = 'Bread (500g)'
  model({ product: name, quantity, days })
  const text = 'Plan ' + quantity + ' ' + name + ' packets, made today, expires in ' + days + (days === 1 ? ' day' : ' days')
  const menu = { revision: 0, products: [{ ...products[1], name }] }
  await expect(proposeBatch(text, menu, config, key)).resolves.toEqual({ ...plan, quantity, days })
})

it.each([
  { quantity: 7, days: 10 }, { quantity: 0 }, { quantity: 1000 }, { quantity: 1.5 }, { quantity: '10' },
  { days: 0 }, { days: 366 }, { days: 7.1 }, { days: '7' },
  { product: 'Sourdough Loaf' }, { product: 'coffee' }, { productId: 'bread' },
  { mfg: 'tomorrow' }, { ingredients: [] }, { barcode: '00123456' }, { action: 'print' }, { stock: true },
])('rejects ungrounded model fields or bounds %#', async override => {
  model({ ...intent, ...override })
  await expect(proposeBatch(prompt, menu, config, key)).rejects.toThrow(BatchError)
})

it.each([
  'Plan bread, mfg today, exp +7 days',
  'Plan 10 bread, exp +7 days',
  'Plan 10 bread, mfg today',
  'Plan 10 brown bread, mfg today, exp +7 days',
  'Plan 10 bread, mfg tomorrow, exp +7 days',
  'Plan 10 bread, mfg today, exp -7 days',
  'Plan 10 bread, mfg today, exp +7 months',
  'Plan 10 bread, mfg today, exp +8 days',
  'Plan 7 bread, mfg today, exp +10 days',
  'Plan 10.5 bread, mfg today, exp +7 days',
  'Plan -10 bread, mfg today, exp +7 days',
  'Plan 10 bread and 2 cakes, mfg today, exp +7 days',
  'Complete a batch of 10 bread packets, mfg today, exp +7 days',
  prompt + ' and print it',
  prompt + ' and deduct inventory',
  prompt + ', exp +8 days',
])('requires an explicit, single, unchanged request for %s', async text => {
  model()
  await expect(proposeBatch(text, menu, config, key)).rejects.toThrow(BatchError)
})

it('requires a unique active menu match for shorthand names', async () => {
  const garlic = { ...products[1], name: 'Garlic Bread', id: 'garlic' }
  model()
  await expect(proposeBatch(prompt, { ...menu, products: [...products, garlic] }, config, key)).rejects.toThrow(BatchError)
  model()
  const archived = products.map(item => ({ ...item, active: item.id !== 'bread' }))
  await expect(proposeBatch(prompt, { ...menu, products: archived }, config, key)).rejects.toThrow(BatchError)
})

it('never substitutes an alias for an archived menu item with the requested name', async () => {
  const archived = { ...products[1], name: 'Bread', id: 'old-bread', active: false }
  model()
  await expect(proposeBatch(prompt, { ...menu, products: [...products, archived] }, config, key))
    .rejects.toMatchObject({ statusCode: 409 })
})

it('refuses to contact the configured API without a required key', async () => {
  const request = connection()
  await expect(proposeBatch(prompt, menu, config)).rejects.toMatchObject({ kind: 'auth' })
  expect(request).not.toHaveBeenCalled()
})

it('surfaces transport errors without returning raw model output or credentials', async () => {
  model('private response')
  await expect(proposeBatch(prompt, menu, config, key)).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining('private'),
  })
  connection().mockResolvedValueOnce(new Response(key, { status: 401 }))
  await expect(proposeBatch(prompt, menu, config, key)).rejects.toMatchObject({
    kind: 'auth', message: expect.not.stringContaining(key),
  })
})
