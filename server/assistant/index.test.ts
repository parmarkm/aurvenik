import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { askSales } from './index'

const config = { baseUrl: 'http://192.168.1.12:11434', model: 'test-model' }
const prompt = "Tell me today's sales"
const stored = { total: 18_000, count: 1, day: '2026-12-12' }
const readToday = vi.fn(async () => ({ ...stored, sales: [] }))
const request = vi.fn<typeof fetch>()

function reply(content: string): Response {
  return Response.json({ done: true, message: { content } })
}

beforeEach(() => {
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it.each([prompt, 'How much did we sell today?', 'Aaj kitni sale hui?'])(
  'returns the stored figures for a model-classified read of %s',
  async (text) => {
    request.mockResolvedValueOnce(reply('{"operation":"sales.today"}'))
    await expect(askSales(text, readToday, config)).resolves.toStrictEqual(stored)
    expect(readToday).toHaveBeenCalledExactlyOnceWith()
    expect(request).toHaveBeenCalledExactlyOnceWith(
      new URL('/api/chat', config.baseUrl),
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
    )
    const body = JSON.parse(String(request.mock.calls[0]?.[1]?.body))
    expect(body).toMatchObject({
      model: config.model,
      stream: false,
      format: {
        additionalProperties: false,
        properties: { operation: { enum: [
          'sales.today', 'sales.products.today', 'sales.receipt.today', 'order', 'menu', 'hold', 'recipe', 'batch', 'branding', 'unsupported',
        ] } },
      },
      messages: [{ role: 'system' }, { role: 'user', content: text }],
    })
  },
)

it('does not read sales for an unsupported request', async () => {
  request.mockResolvedValueOnce(reply('{"operation":"unsupported"}'))
  await expect(askSales('Void the sale', readToday, config)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
})

it.each([
  '{"operation":"sales.today","total":999999}',
  '{"operation":"sales.delete"}',
  'unstructured output',
])('rejects invalid model output %s before reading anything', async (output) => {
  request.mockResolvedValueOnce(reply(output))
  await expect(askSales(prompt, readToday, config)).rejects.toMatchObject({
    statusCode: 503, message: 'The local assistant is unavailable.',
  })
  expect(readToday).not.toHaveBeenCalled()
})

it.each(['http://10.example.com', 'https://example.com', 'https://8.8.8.8', 'file:///tmp'])(
  'blocks nonlocal or non-HTTP configuration %s',
  async (baseUrl) => {
    await expect(askSales(prompt, readToday, { ...config, baseUrl })).rejects.toMatchObject({
      statusCode: 503,
    })
    expect(request).not.toHaveBeenCalled()
    expect(readToday).not.toHaveBeenCalled()
  },
)

it('offers no external fallback and hides upstream diagnostics', async () => {
  request.mockRejectedValueOnce(new Error('internal error'))
  await expect(askSales(prompt, readToday, config)).rejects.toMatchObject({
    statusCode: 503, message: 'The local assistant is unavailable.',
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(readToday).not.toHaveBeenCalled()
})

it.each(['test:cloud', 'test:8b-cloud'])('rejects Ollama cloud model %s before sending the prompt', async (model) => {
  await expect(askSales(prompt, readToday, { ...config, model })).rejects.toMatchObject({ statusCode: 503 })
  expect(request).not.toHaveBeenCalled()
})

it('does not reuse the first result for repeated requests', async () => {
  request.mockImplementation(async () => reply('{"operation":"sales.today"}'))
  await expect(askSales(prompt, readToday, config)).resolves.toStrictEqual(stored)
  const now = { ...stored, count: 2, total: 36_000 }
  readToday.mockResolvedValueOnce({ ...now, sales: [] })
  await expect(askSales(prompt, readToday, config)).resolves.toStrictEqual(now)
  expect(readToday).toHaveBeenCalledTimes(2)
})

it('does not treat a storage failure as a model failure or a zero total', async () => {
  request.mockResolvedValueOnce(reply('{"operation":"sales.today"}'))
  const failure = new Error('Read failed')
  readToday.mockRejectedValueOnce(failure)
  await expect(askSales(prompt, readToday, config)).rejects.toBe(failure)
})
