import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { discoverApi } from './discovery'

const api = 'http://127.0.0.1:4000'
const key = 'test-token-only'
const secret = 'private-diagnostic'
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function fail(status: number) {
  request.mockResolvedValueOnce(new Response(secret, { status }))
}

function urls() {
  return request.mock.calls.map(([url]) => String(url))
}

it('returns only unique local names and valid token limits on the first supported route', async () => {
  const data = [
    { model_name: 'small', litellm_params: { api_key: secret } },
    { model_name: 'small' },
    { model_name: 'default', model_info: { max_input_tokens: 32768, max_tokens: 2048, owner: secret } },
    { model_name: 'other', model_info: { max_input_tokens: -1, max_tokens: secret } },
    { model_name: 'remote:cloud' }, { model_name: 'bad name' },
  ]
  request.mockResolvedValueOnce(Response.json({ data, secret }))
  await expect(discoverApi(api, key)).resolves.toStrictEqual({
    catalog: 'info', models: ['small', 'default', 'other'],
    limits: [{ name: 'default', maxInputTokens: 32768, maxTokens: 2048 }],
  })
  expect(urls()).toEqual([api + '/model/info'])
  const init = request.mock.calls[0][1]
  expect(init?.redirect).toBe('error')
  expect(init?.signal).toBeInstanceOf(AbortSignal)
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ' + key)
})

it.each([401, 403, 404, 405])('finds a public list after the first route returns %i', async status => {
  fail(status)
  request.mockResolvedValueOnce(Response.json({ data: [{ id: 'default' }, { id: 'remote:cloud' }] }))
  await expect(discoverApi(api)).resolves.toStrictEqual({ catalog: 'models', models: ['default'] })
  expect(urls()).toEqual([api + '/model/info', api + '/v1/models'])
  for (const [, init] of request.mock.calls) {
    expect(new Headers(init?.headers).has('authorization')).toBe(false)
  }
})

it('skips unsupported responses and removes remote aliases from the tags list', async () => {
  request.mockResolvedValueOnce(new Response('<html>Unrelated UI</html>'))
  request.mockResolvedValueOnce(Response.json({ data: [{ id: 5 }] }))
  request.mockResolvedValueOnce(Response.json({ models: [
    { name: 'qwen2.5:7b' }, { name: 'qwen2.5:7b' }, { name: 'bad name' },
    { name: 'alias', model: 'test:cloud' }, { name: 'other', remote_host: secret },
    { name: 'proxy', remote_model: 'upstream' }, { name: 'test:8b-cloud' },
  ] }))
  await expect(discoverApi(api)).resolves.toStrictEqual({ catalog: 'tags', models: ['qwen2.5:7b'] })
  expect(urls()).toEqual([api + '/model/info', api + '/v1/models', api + '/api/tags'])
})

it('distinguishes an empty supported catalog from a missing route', async () => {
  request.mockResolvedValueOnce(Response.json({ data: [] }))
  await expect(discoverApi(api)).resolves.toStrictEqual({ catalog: 'info', models: [] })
  expect(request).toHaveBeenCalledTimes(1)
})

it.each([401, 403])('stops immediately when a supplied key is rejected with %i', async status => {
  fail(status)
  await expect(discoverApi(api, key)).rejects.toMatchObject({
    kind: 'auth', message: expect.not.stringContaining(secret),
  })
  expect(request).toHaveBeenCalledTimes(1)
})

it('asks for a key when no route is public and at least one requires it', async () => {
  fail(404)
  fail(401)
  fail(405)
  await expect(discoverApi(api)).rejects.toMatchObject({ kind: 'auth' })
  expect(request).toHaveBeenCalledTimes(3)
})

it.each([
  ['info', '/model/info', { data: [{ model_name: key }, { model_name: 'default' }] }],
  ['models', '/v1/models', { data: [{ id: 'echo-' + key }, { id: 'default' }] }],
  ['tags', '/api/tags', { models: [{ name: key + '-echo' }, { name: 'default' }] }],
])('filters reflected credentials in %s model names before returning a list', async (catalog, path, json) => {
  request.mockImplementation(async url => String(url) === api + path
    ? Response.json(json)
    : new Response(secret, { status: 404 }))
  await expect(discoverApi(api, key + '\n')).resolves.toStrictEqual({ catalog, models: ['default'] })
})

it('does not follow redirects with a key', async () => {
  request.mockResolvedValueOnce(Response.redirect('https://example.com'))
  fail(404)
  fail(404)
  await expect(discoverApi(api, key)).rejects.toThrow()
  for (const url of urls()) expect(new URL(url).origin).toBe(api)
  for (const [, init] of request.mock.calls) expect(init?.redirect).toBe('error')
})

it('stops after a connection timeout and hides diagnostics', async () => {
  request.mockRejectedValueOnce(new DOMException(secret, 'TimeoutError'))
  await expect(discoverApi(api)).rejects.toMatchObject({
    kind: 'unavailable', message: expect.not.stringContaining(secret),
  })
  expect(request).toHaveBeenCalledTimes(1)
})

it.each(['https://example.com', 'http://user@localhost', api + '/path', api + '?secret=1'])(
  'rejects unsafe origin %s before making a request', async url => {
    await expect(discoverApi(url, key)).rejects.toMatchObject({ kind: 'invalid' })
    expect(request).not.toHaveBeenCalled()
  },
)
