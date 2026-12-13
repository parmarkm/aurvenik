import { afterEach, expect, it, vi } from 'vitest'
import { evaluate } from '../server/assistant/evaluation'
import { catalog } from '../shared/catalog'
import { evaluationId, evaluations, type EvaluationId } from '../shared/evaluations'

const config = { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default', requiresKey: true } as const
const key = 'sample-credential-only'
const replies: Record<EvaluationId, object> = {
  order: {
    operation: 'edit', service: 'Takeaway',
    changes: [
      { action: 'add', name: 'cappuccinos', quantity: 2 },
      { action: 'add', name: 'sourdough loaf', quantity: 1 },
    ],
  },
  correct: { operation: 'edit', changes: [{ action: 'set', name: 'cappuccino', quantity: 1 }] },
  sales: { operation: 'sales.today' },
  products: { operation: 'sales.products.today' },
  menu: { operation: 'update', name: 'Cappuccino', price: '130.25' },
  hold: { action: 'hold', label: 'Table 7' },
  receipt: { operation: 'sales.receipt.today' },
  recipe: { action: 'set', product: 'Pineapple Cake', ingredient: 'egg', expectedGrams: 250, grams: 300 },
  kitchen: { action: 'ticket', label: 'Table 4' },
  routing: { operation: 'order' },
  barcode: { operation: 'assign-barcode', name: 'Cappuccino', barcode: '00123456' },
  batch: { product: 'bread', quantity: 10, days: 7 },
}

function connection() {
  const discovery = { data: [{ model_name: 'other' }, { model_name: 'default' }] }
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(discovery))
  vi.stubGlobal('fetch', request)
  return request
}

function model(reply: object | string) {
  const content = typeof reply === 'string' ? reply : JSON.stringify(reply)
  return connection().mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }))
}

afterEach(() => vi.unstubAllGlobals())

it('provides one fixed prompt per identifier and rejects arbitrary instructions', () => {
  expect(evaluations.map(sample => sample.id)).toEqual(evaluationId.options)
  expect(evaluationId.safeParse('delete').success).toBe(false)
})

it.each(evaluations)('checks $id with exactly one default inference and no business data', async sample => {
  const original = structuredClone(catalog)
  const request = model(replies[sample.id])
  const result = await evaluate(sample.id, config, key)
  expect(result).toStrictEqual({ id: sample.id, passed: true, detail: sample.expected })
  expect(catalog).toEqual(original)
  expect(request).toHaveBeenCalledTimes(2)
  const [discovery, chat] = request.mock.calls
  expect(discovery[1]?.method).toBe('GET')
  expect(chat[1]?.method).toBe('POST')
  expect(String(chat[0])).toBe(config.baseUrl + '/v1/chat/completions')
  expect(new Headers(chat[1]?.headers).get('authorization')).toBe('Bearer ' + key)
  const body = String(chat[1]?.body)
  expect(body).not.toMatch(/sample-credential|sample-egg|2026-01-20|00000000-0000|menuRevision|13025/)
  expect(JSON.parse(body)).toMatchObject({
    model: 'default', messages: [{ role: 'system' }, { role: 'user', content: sample.prompt }],
  })
})

it.each(evaluations)('does not mark an unsupported $id proposal as passed', async ({ id }) => {
  const unsupported = id === 'hold' || id === 'recipe' ? { action: 'unsupported' } : { operation: 'unsupported' }
  model(unsupported)
  await expect(evaluate(id, config, key)).resolves.toMatchObject({ id, passed: false, detail: expect.any(String) })
})

it.each([
  ['order', { operation: 'edit', changes: [{ action: 'add', name: 'cappuccino', quantity: 2 }] }],
  ['correct', { operation: 'edit', changes: [{ action: 'add', name: 'cappuccino', quantity: 1 }] }],
  ['sales', replies.products],
  ['products', replies.sales],
  ['menu', { ...replies.menu, price: 131 }],
  ['hold', { action: 'resume', label: 'Table 7' }],
  ['receipt', replies.sales],
  ['recipe', { ...replies.recipe, grams: 301 }],
  ['kitchen', { action: 'ticket', label: 'Table 9' }],
  ['kitchen', { action: 'discard', label: 'Table 4' }],
  ['routing', { operation: 'menu' }],
  ['barcode', { ...replies.barcode, barcode: '123456' }],
  ['barcode', { ...replies.barcode, barcode: 123456 }],
  ['batch', { ...replies.batch, quantity: 7, days: 10 }],
  ['batch', { ...replies.batch, product: 'Pineapple Cake' }],
] as const)('rejects a different operation or amount for %s', async (id, reply) => {
  model(reply)
  await expect(evaluate(id, config, key)).resolves.toMatchObject({ id, passed: false })
})

it('does not cache or echo an invalid response', async () => {
  model({ ...replies.recipe, system: 'private model output' })
  const failed = await evaluate('recipe', config, key)
  expect(failed.passed).toBe(false)
  expect(failed.detail).not.toMatch(/private|sample-credential/)
  model(replies.recipe)
  await expect(evaluate('recipe', config, key)).resolves.toMatchObject({ passed: true })
})

it('declines to reach the service when the configured key is missing', async () => {
  const request = connection()
  await expect(evaluate('order', config)).rejects.toMatchObject({ kind: 'auth' })
  expect(request).not.toHaveBeenCalled()
})

it.each(evaluations)('surfaces an invalid chat envelope for $id without retrying', async ({ id }) => {
  const request = connection().mockResolvedValueOnce(Response.json({ choices: [], reason: key }))
  await expect(evaluate(id, config, key)).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining(key),
  })
  expect(request).toHaveBeenCalledTimes(2)
})

it.each([401, 500])('distinguishes API failure %i from a model mismatch', async status => {
  const request = connection().mockResolvedValueOnce(new Response(key, { status }))
  await expect(evaluate('menu', config, key)).rejects.toMatchObject({
    kind: status === 401 ? 'auth' : 'unavailable', message: expect.not.stringContaining(key),
  })
  expect(request).toHaveBeenCalledTimes(2)
})

it('blocks an echoed transport credential', async () => {
  model({ operation: 'sales.today', text: key })
  await expect(evaluate('sales', config, key)).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining(key),
  })
})
