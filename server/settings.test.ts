import { counterFixture } from '../tests/menu-fixture'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { defaultSettings, type Section, type Settings } from '../shared/settings'
import { buildSignedInApp as buildApp } from '../tests/fixture-app'

const env = { baseUrl: 'http://localhost:11434', model: 'initial' }
const ai = { enabled: true, baseUrl: 'http://192.168.1.50:11434', model: 'default', catalog: 'tags', requiresKey: false }
const ask = { method: 'POST', url: '/api/assistant', payload: { prompt: 'Sales today?' } } as const
const figures = { day: '2026-12-12', count: 1, total: 18000 }

afterEach(() => vi.unstubAllGlobals())

async function tagServer(url: URL | string | Request) {
  if (String(url).endsWith('/api/chat')) {
    return Response.json({ done: true, message: { content: '{"operation":"sales.today"}' } })
  }
  if (String(url).endsWith('/api/tags')) return Response.json({ models: [{ name: ai.model }] })
  return new Response(null, { status: 404 })
}

function counter(config?: typeof env) {
  const saved: Partial<Settings> = {}
  const settings = {
    read: async () => ({ ...saved }),
    async write<K extends Section>(section: K, value: Settings[K]) {
      saved[section] = value
    },
  }
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  const today = vi.fn(async () => ({ ...figures, sales: [] }))
  const app = buildApp({ ...counterFixture(), settings, today, checkout: vi.fn() }, config)
  onTestFinished(async () => { await app.close() })
  const read = async () => (await app.inject('/api/settings')).json()
  const save = (section: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'PUT', url: `/api/settings/${section}`, payload })
  const probe = (baseUrl: string) =>
    app.inject({ method: 'POST', url: '/api/settings/ai/test', payload: { baseUrl } })
  return { app, read, save, probe, request, saved, today }
}

test('saving and repeating a section preserves all other choices', async () => {
  const { read, save, request } = counter()
  request.mockImplementation(tagServer)
  expect(await read()).toEqual(defaultSettings)
  const general = { ...defaultSettings.general, businessName: 'Lake Café', defaultService: 'Takeaway' }
  const receipt = { footer: 'Thank you!', showContact: false }
  await save('general', general)
  await save('ai', ai)
  await save('receipt', receipt)
  const again = await save('receipt', receipt)
  expect(again.json()).toEqual({ ...defaultSettings, general, ai, receipt })
  expect(await read()).toEqual(again.json())
})

test('invalid sections and values leave the saved settings unchanged', async () => {
  const { save, saved } = counter()
  expect((await save('unknown', {})).statusCode).toBe(404)
  expect((await save('general', { ...defaultSettings.general, businessName: ' ' })).statusCode).toBe(400)
  expect((await save('receipt', { footer: '', showContact: 'false' })).statusCode).toBe(400)
  for (const model of ['', 'demo:cloud', 'demo:8b-cloud']) {
    expect((await save('ai', { ...ai, model })).statusCode).toBe(400)
  }
  expect((await save('ai', { ...ai, apiKey: 'private' })).statusCode).toBe(400)
  expect(saved).toEqual({})
})

test.each([
  'https://example.com', 'https://8.8.8.8', 'http://user:private@localhost:11434',
  'http://localhost:11434/?token=private', 'http://127.0.0.1/private',
])('unsafe endpoint %s is never exposed, saved or contacted', async baseUrl => {
  const { read, save, probe, request, saved } = counter({ ...env, baseUrl })
  expect(await read()).toEqual(defaultSettings)
  expect((await save('ai', { ...ai, baseUrl })).statusCode).toBe(400)
  expect((await probe(baseUrl)).statusCode).toBe(400)
  expect(saved).toEqual({})
  expect(request).not.toHaveBeenCalled()
})

test('disabling AI overrides environment defaults immediately', async () => {
  const { app, save, read, request, today } = counter(env)
  expect((await read()).ai).toEqual({ ...env, enabled: true })
  await save('ai', defaultSettings.ai)
  expect((await app.inject('/api/status')).json()).toEqual({ assistant: false })
  expect((await app.inject(ask)).statusCode).toBe(503)
  expect(request).not.toHaveBeenCalled()
  expect(today).not.toHaveBeenCalled()
})

test('probing an unsaved server lists models without changing settings or reading sales', async () => {
  const { probe, request, read, saved, today } = counter(env)
  request.mockImplementation(tagServer)
  expect((await probe(ai.baseUrl)).json()).toEqual({
    models: [ai.model], state: 'ready', catalog: 'tags', requiresKey: false,
  })
  expect(request).toHaveBeenLastCalledWith(new URL('/api/tags', ai.baseUrl), expect.anything())
  expect(saved).toEqual({})
  expect((await read()).ai).toEqual({ ...env, enabled: true })
  expect(today).not.toHaveBeenCalled()
})

test('the next sales question uses the newly saved endpoint and model', async () => {
  const { app, save, request, today } = counter(env)
  request.mockImplementation(tagServer)
  expect((await app.inject(ask)).json()).toEqual(figures)
  await save('ai', ai)
  expect((await app.inject(ask)).json()).toEqual(figures)
  const calls = request.mock.calls.filter(([, init]) => init?.method === 'POST')
    .map(([url, init]) => [String(url), JSON.parse(String(init?.body)).model])
  expect(calls).toEqual([[`${env.baseUrl}/api/chat`, env.model], [`${ai.baseUrl}/api/chat`, ai.model]])
  expect(today).toHaveBeenCalledTimes(2)
})

test('existing connection records load without provider labels or exposing a key', async () => {
  const { saved, read } = counter()
  const direct = { ...env, enabled: true }
  saved.ai = { ...direct }
  expect((await read()).ai).toEqual(direct)
  Object.assign(saved.ai, { provider: 'ollama' })
  expect((await read()).ai).toEqual(direct)
  const gateway = { enabled: true, baseUrl: 'http://127.0.0.1:4000', model: 'default' }
  saved.ai = { ...gateway }
  Object.assign(saved.ai, { provider: 'litellm' })
  expect((await read()).ai).toEqual({ ...gateway, catalog: 'info', requiresKey: true })
  Object.assign(saved.ai, { apiKey: 'never-return' })
  expect((await read()).ai).toEqual(defaultSettings.ai)
})
