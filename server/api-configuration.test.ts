import { counterFixture } from '../tests/menu-fixture'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp as buildApp } from '../tests/fixture-app'
import { defaultSettings, type Section, type Settings } from '../shared/settings'

afterEach(() => vi.unstubAllGlobals())

const baseUrl = 'http://192.168.1.9:6789'
const apiKey = 'test-key-only'
const selected = { enabled: true, baseUrl, catalog: 'info', model: 'default', requiresKey: true }
const figures = { total: 18000, count: 1, day: '2026-12-13' }
const ask = { method: 'POST', url: '/api/assistant', payload: { prompt: 'Total sales today?' } } as const
const today = '{"operation":"sales.today"}'

function server(auth: 'none' | 'all' | 'chat') {
  const state = { names: ['other', 'default'], content: today }
  const request = vi.fn<typeof fetch>(async (url, init) => {
    const chat = String(url) === baseUrl + '/v1/chat/completions'
    const needsKey = auth === 'all' || (chat && auth === 'chat')
    if (needsKey && new Headers(init?.headers).get('Authorization') !== 'Bearer ' + apiKey) {
      return new Response('private upstream error', { status: 401 })
    }
    if (chat) return Response.json({ choices: [{ message: { content: state.content } }] })
    if (String(url) !== baseUrl + '/model/info') return new Response(null, { status: 404 })
    return Response.json({ data: state.names.map(model_name => ({ model_name, secret: apiKey })) })
  })
  vi.stubGlobal('fetch', request)
  const chats = () => request.mock.calls.filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(String(init?.body)))
  return { request, chats, state }
}

function counter(auth: 'none' | 'all' | 'chat' = 'none') {
  const stored: Partial<Settings> = {}
  const settings = {
    read: async () => ({ ...stored }),
    async write<K extends Section>(name: K, value: Settings[K]) { stored[name] = value },
  }
  const secrets = new Map<string, string>()
  const keys = {
    read: vi.fn(async (url: string) => secrets.get(url)),
    save: vi.fn(async (url: string, token: string) => { secrets.set(url, token) }),
  }
  const readSales = vi.fn(async () => ({ ...figures, sales: [] }))
  const checkout = vi.fn()
  const app = buildApp({ ...counterFixture(), settings, today: readSales, checkout }, undefined, keys)
  onTestFinished(async () => { await app.close() })
  const save = (payload: Record<string, unknown>) => app.inject({ method: 'PUT', url: '/api/settings/ai', payload })
  const check = (step: 'test' | 'test-model', options = {}) =>
    app.inject({ method: 'POST', url: '/api/settings/ai/' + step, payload: { baseUrl, ...options } })
  return { app, stored, keys, readSales, checkout, save, check, ...server(auth) }
}

test('discovery and the sample question use no secrets, sales or settings writes for an open API', async () => {
  const { app, check, readSales, checkout, keys, chats } = counter()
  expect((await check('test')).json()).toEqual({
    state: 'ready', requiresKey: false, models: ['other', 'default'], catalog: 'info',
  })
  expect((await check('test-model')).json()).toEqual({ ok: true, requiresKey: false })
  expect((await app.inject('/api/settings')).json()).toEqual(defaultSettings)
  expect(keys.read).not.toHaveBeenCalled()
  expect(keys.save).not.toHaveBeenCalled()
  expect(readSales).not.toHaveBeenCalled()
  expect(checkout).not.toHaveBeenCalled()
  expect(chats()).toHaveLength(1)
  expect(chats()[0].model).toBe('default')
  expect(chats()[0].messages[1]).toEqual({ role: 'user', content: 'What are today’s sales?' })
})

test.each(['all', 'chat'] as const)('requests credentials only on an auth challenge for %s', async auth => {
  const { check, keys, stored, readSales } = counter(auth)
  const step = auth === 'all' ? 'test' : 'test-model'
  if (auth === 'chat') expect((await check('test')).json().requiresKey).toBe(false)
  expect((await check(step)).json()).toEqual({ state: 'key-required', rejected: false })
  expect((await check(step, { apiKey: 'wrong' })).json()).toEqual({ state: 'key-required', rejected: true })
  expect((await check('test-model', { apiKey })).json()).toEqual({ ok: true, requiresKey: true })
  expect(keys.read).toHaveBeenCalledExactlyOnceWith(baseUrl)
  expect(keys.save).not.toHaveBeenCalled()
  expect(stored).toEqual({})
  expect(readSales).not.toHaveBeenCalled()
})

test('a public catalog cannot cause a working key to be replaced with one rejected by chat', async () => {
  const { save, app, keys, readSales, checkout } = counter('chat')
  expect((await save({ ...selected, apiKey })).statusCode).toBe(200)
  const rejected = await save({ ...selected, apiKey: 'invalid-credential' })
  expect(rejected.statusCode).toBe(503)
  expect(rejected.body).not.toContain('invalid-credential')
  expect(rejected.body).not.toContain('private upstream error')
  expect(keys.save).toHaveBeenCalledExactlyOnceWith(baseUrl, apiKey)
  expect(readSales).not.toHaveBeenCalled()
  expect(checkout).not.toHaveBeenCalled()
  expect((await app.inject(ask)).json()).toEqual(figures)
})

test('successful saves isolate the key, reuse it for default and still allow disabling AI offline', async () => {
  const { app, save, check, stored, readSales, checkout, keys, chats, request } = counter('all')
  expect((await save(selected)).statusCode).toBe(503)
  expect((await save({ ...selected, apiKey: 'wrong' })).statusCode).toBe(503)
  expect(keys.save).not.toHaveBeenCalled()
  expect((await save({ ...selected, apiKey })).json().ai).toEqual(selected)
  expect(keys.save).toHaveBeenCalledExactlyOnceWith(baseUrl, apiKey)
  expect(stored).toEqual({ ai: selected })
  expect((await app.inject('/api/settings')).json()).toEqual({ ...defaultSettings, ai: selected })
  expect((await check('test')).json()).toMatchObject({ state: 'ready', requiresKey: true })
  expect((await check('test-model', { apiKey: 'wrong' })).json()).toEqual({ state: 'key-required', rejected: true })
  expect((await app.inject(ask)).json()).toEqual(figures)
  expect(chats().at(-1).model).toBe('default')
  expect(chats().at(-1).messages[1]).toEqual({ role: 'user', content: ask.payload.prompt })
  expect(readSales).toHaveBeenCalledTimes(1)
  expect(checkout).not.toHaveBeenCalled()
  request.mockReset().mockRejectedValue(new Error('offline'))
  expect((await save({ ...selected, enabled: false })).statusCode).toBe(200)
  expect((await app.inject(ask)).statusCode).toBe(503)
  expect(request).not.toHaveBeenCalled()
})

test.each([{ model: 'other' }, { provider: 'old' }, { keyPath: 'other' }, { apiKey: 'two lines' }])(
  'connection, model and save reject invalid inputs %#', async overrides => {
    const { save, check, keys, request, stored } = counter()
    expect((await save({ ...selected, ...overrides })).statusCode).toBe(400)
    for (const step of ['test', 'test-model'] as const) expect((await check(step, overrides)).statusCode).toBe(400)
    expect(stored).toEqual({})
    expect(keys.save).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  },
)

test('removing default prevents inference even when another model is available', async () => {
  const { app, save, check, readSales, state, chats } = counter()
  const setup = { ...selected, requiresKey: false }
  expect((await save(setup)).statusCode).toBe(200)
  expect((await save(setup)).statusCode).toBe(200)
  state.names = ['other']
  expect((await check('test-model')).statusCode).toBe(503)
  expect((await app.inject(ask)).statusCode).toBe(503)
  expect(chats()).toHaveLength(0)
  expect(readSales).not.toHaveBeenCalled()
})

test.each([
  ['{"operation":"unsupported"}', 422],
  ['{"operation":"sales.today","total":0}', 503],
  ['{"operation":"orders.create"}', 503],
  ['invalid', 503],
] as const)('unexpected model answer %s cannot trigger a read or write', async (content, expected) => {
  const { app, save, check, readSales, checkout, state, chats } = counter()
  await save({ ...selected, requiresKey: false })
  state.content = content
  expect((await check('test-model')).statusCode).toBe(503)
  expect((await app.inject(ask)).statusCode).toBe(expected)
  expect(chats()).toHaveLength(2)
  expect(readSales).not.toHaveBeenCalled()
  expect(checkout).not.toHaveBeenCalled()
})
