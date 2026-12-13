import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { buildApp } from './app'
import { defaultSettings, type Section, type Settings } from '../shared/settings'

vi.mock('node:fs/promises', () => ({ readFile: async () => 'fixture-gateway-key' }))
afterEach(() => vi.unstubAllGlobals())

const server = { provider: 'litellm', baseUrl: 'http://127.0.0.1:4000' }
const config = { ...server, model: 'default' }
const selected = { ...config, enabled: true }
const figures = { total: 18000, count: 1, day: '2026-12-13' }
const ask = { method: 'POST', url: '/api/assistant', payload: { prompt: 'Total sales today?' } } as const
const probe = { method: 'POST', url: '/api/settings/ai/test-model', payload: config } as const
const today = '{"operation":"sales.today"}'

function catalog() {
  return Response.json({ data: [{ model_name: 'another' }, { model_name: 'default' }] })
}

function completion(content: string) {
  return Response.json({ choices: [{ message: { content } }] })
}

function counter() {
  const stored: Partial<Settings> = {}
  const settings = {
    read: async () => ({ ...stored }),
    async write<K extends Section>(name: K, value: Settings[K]) {
      stored[name] = value
    },
  }
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  const readSales = vi.fn(async () => ({ ...figures, sales: [] }))
  const checkout = vi.fn()
  const app = buildApp({ settings, today: readSales, checkout })
  onTestFinished(async () => { await app.close() })
  const save = (payload: Record<string, unknown>) =>
    app.inject({ method: 'PUT', url: '/api/settings/ai', payload })
  return { app, readSales, checkout, request, save }
}

test('connection and model probes do not change settings or touch any sales', async () => {
  const { app, readSales, checkout, request } = counter()
  request.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(catalog()).mockResolvedValueOnce(completion(today))
  const info = await app.inject({ method: 'POST', url: '/api/settings/ai/test', payload: server })
  expect(info.json()).toEqual({ models: ['another', 'default'], limits: [] })
  expect((await app.inject(probe)).json()).toEqual({ ok: true })
  expect((await app.inject('/api/settings')).json()).toEqual(defaultSettings)
  expect(readSales).not.toHaveBeenCalled()
  expect(checkout).not.toHaveBeenCalled()
  const { model, messages } = JSON.parse(String(request.mock.calls[2][1]?.body))
  expect(model).toBe('default')
  expect(messages[1]).toEqual({ role: 'user', content: 'What are today’s sales?' })
})

test('the saved provider always uses default for classification and reads totals from the counter', async () => {
  const { app, save, readSales, checkout, request } = counter()
  expect((await save(selected)).json().ai).toStrictEqual(selected)
  expect((await save(selected)).json().ai).toStrictEqual(selected)
  request.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(completion(today))
  expect((await app.inject(ask)).json()).toEqual(figures)
  const body = JSON.parse(String(request.mock.calls[1][1]?.body))
  expect(body.model).toBe('default')
  expect(body.messages[1]).toEqual({ role: 'user', content: ask.payload.prompt })
  expect(readSales).toHaveBeenCalledTimes(1)
  expect(checkout).not.toHaveBeenCalled()
  await save({ ...selected, enabled: false })
  expect((await app.inject(ask)).statusCode).toBe(503)
  expect(request).toHaveBeenCalledTimes(2)
})

test.each([{ model: 'another' }, { baseUrl: 'http://127.0.0.1:5000' }, { apiKey: 'abc' }, { keyPath: 'other' }])(
  'provider settings and tests reject browser overrides %#', async overrides => {
    const { save, app, request } = counter()
    const payload = { ...config, ...overrides }
    expect((await save({ ...payload, enabled: true })).statusCode).toBe(400)
    expect((await app.inject({ ...probe, payload })).statusCode).toBe(400)
    expect((await app.inject('/api/settings')).json()).toEqual(defaultSettings)
    expect(request).not.toHaveBeenCalled()
  },
)

test('removing default prevents inference even when another model is available', async () => {
  const { app, save, readSales, request } = counter()
  await save(selected)
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'another' }] }))
  const response = await app.inject(ask)
  expect(response.statusCode).toBe(503)
  expect(response.json().message).toContain('default')
  expect(request).toHaveBeenCalledExactlyOnceWith(new URL('/model/info', server.baseUrl), expect.anything())
  expect(readSales).not.toHaveBeenCalled()
})

test.each([
  ['{"operation":"unsupported"}', 422],
  ['{"operation":"sales.today","total":0}', 503],
  ['{"operation":"orders.create"}', 503],
  ['invalid', 503],
] as const)('rejects unexpected model answer %s during the test and in Ask AI', async (content, expected) => {
  const { app, save, readSales, checkout, request } = counter()
  await save(selected)
  for (const input of [probe, ask]) {
    request.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(completion(content))
    expect((await app.inject(input)).statusCode).toBe(expected)
  }
  expect(request).toHaveBeenCalledTimes(4)
  expect(readSales).not.toHaveBeenCalled()
  expect(checkout).not.toHaveBeenCalled()
})
