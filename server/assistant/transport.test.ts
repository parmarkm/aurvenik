import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { requestJson } from './transport'

const url = new URL('http://192.168.1.20:8081/v1/chat/completions')
const key = 'fixture-auth-token'
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

it('uses separate timeouts and credentials for discovery and completion', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  const catalog = new URL('/v1/models', url)
  request.mockResolvedValueOnce(Response.json({ data: [] }))
  request.mockResolvedValueOnce(Response.json({ choices: [] }))
  await expect(requestJson(catalog)).resolves.toEqual({ data: [] })
  await expect(requestJson(url, key + '\n', '{}')).resolves.toEqual({ choices: [] })
  expect(timeout).toHaveBeenNthCalledWith(1, 5000)
  expect(timeout).toHaveBeenNthCalledWith(2, 45000)
  expect(request).toHaveBeenNthCalledWith(1, catalog, {
    method: 'GET', redirect: 'error', headers: {}, signal: expect.any(AbortSignal),
  })
  expect(request).toHaveBeenNthCalledWith(2, url, {
    method: 'POST', redirect: 'error', signal: expect.any(AbortSignal), body: '{}',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
  })
})

it.each([
  'https://example.com/v1/models', 'https://8.8.8.8/', 'file:///tmp/key',
  'http://name:password@localhost:4000', 'http://user@127.0.0.1',
])('blocks credential delivery to unsafe destination %s', async destination => {
  await expect(requestJson(new URL(destination), key, '{}')).rejects.toMatchObject({ kind: 'invalid' })
  expect(request).not.toHaveBeenCalled()
})

it('rejects a multiline credential before sending the request', async () => {
  await expect(requestJson(url, key + '\nX-Extra: header', '{}')).rejects.toMatchObject({
    message: expect.not.stringContaining(key),
  })
  expect(request).not.toHaveBeenCalled()
})

it.each([
  [401, 'auth'], [403, 'auth'], [404, 'missing'], [405, 'missing'],
  [307, 'unavailable'], [429, 'unavailable'], [500, 'unavailable'],
] as const)('classifies HTTP %i and hides the response body', async (status, kind) => {
  request.mockResolvedValueOnce(new Response(key, { status }))
  await expect(requestJson(url, key, '{}')).rejects.toMatchObject({
    statusCode: 503, kind, message: expect.not.stringContaining(key),
  })
  expect(request).toHaveBeenCalledTimes(1)
})

it('reports malformed JSON without surfacing the parser input', async () => {
  request.mockResolvedValueOnce(new Response(key))
  await expect(requestJson(url, key, '{}')).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining(key),
  })
})

it.each([
  [new DOMException(key, 'TimeoutError'), /timed out/i],
  [new TypeError(key), /reach/i],
] as const)('reports failures safely with no retry %#', async (failure, message) => {
  request.mockRejectedValueOnce(failure)
  await expect(requestJson(url, key, '{}')).rejects.toMatchObject({
    kind: 'unavailable', message: expect.stringMatching(message),
  })
  expect(request).toHaveBeenCalledTimes(1)
})
