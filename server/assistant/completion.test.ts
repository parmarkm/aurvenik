import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { complete } from './completion'

const baseUrl = 'http://127.0.0.1:4000'
const messages = [{ role: 'user', content: 'What are today’s sales?' }]
const format = { type: 'object', additionalProperties: false }
const key = 'test-token-only'
const content = '{"operation":"sales.today"}'
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function info(names: string[] = ['named-model', 'default']) {
  request.mockResolvedValueOnce(Response.json({ data: names.map(model_name => ({ model_name })) }))
}

function unavailable() {
  request.mockResolvedValueOnce(new Response(null, { status: 404 }))
}

function tags(names: string[]) {
  unavailable()
  unavailable()
  request.mockResolvedValueOnce(Response.json({ models: names.map(name => ({ name })) }))
}

function onlyPrompt() {
  const posts = request.mock.calls.filter(([, init]) => init?.method === 'POST')
  expect(posts).toHaveLength(1)
  const [url, init] = posts[0]
  return { path: String(url), headers: new Headers(init?.headers), payload: JSON.parse(String(init?.body)) }
}

it.each(['/model/info', '/v1/models'])('uses the default JSON chat route for %s', async path => {
  if (path === '/model/info') info()
  else {
    unavailable()
    request.mockResolvedValueOnce(Response.json({ data: [{ id: 'named-model' }, { id: 'default' }] }))
  }
  request.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }], private: key }))
  await expect(complete({ baseUrl }, messages, format, key)).resolves.toBe(content)
  const sent = onlyPrompt()
  expect(sent.path).toBe(baseUrl + '/v1/chat/completions')
  expect(sent.headers.get('authorization')).toBe('Bearer ' + key)
  expect(sent.payload).toStrictEqual({
    model: 'default', messages, response_format: { type: 'json_object' }, stream: false, temperature: 0,
  })
})

it.each([
  { names: ['other', 'default:latest'], expected: 'default:latest' },
  { names: ['default:latest', 'default'], expected: 'default' },
])('sends the schema to the tag chat route using $expected', async ({ names, expected }) => {
  tags(names)
  request.mockResolvedValueOnce(Response.json({ done: true, message: { content } }))
  await expect(complete({ baseUrl }, messages, format)).resolves.toEqual(content)
  const sent = onlyPrompt()
  expect(sent.path).toBe(baseUrl + '/api/chat')
  expect(sent.headers.has('authorization')).toBe(false)
  expect(sent.payload).toStrictEqual({
    model: expected, messages, stream: false, options: { temperature: 0 }, format,
  })
})

it.each(['named', 'default:latest', 'default-cloud'])('does not substitute %s on the JSON route', async name => {
  info([name])
  await expect(complete({ baseUrl }, messages, format)).rejects.toMatchObject({ kind: 'invalid' })
  expect(request).toHaveBeenCalledTimes(1)
  expect(request.mock.calls[0][1]?.method).toBe('GET')
})

it('refuses to send the prompt after a saved route changes', async () => {
  info()
  const saved = { baseUrl, model: 'default', catalog: 'tags' } as const
  await expect(complete(saved, messages, format)).rejects.toMatchObject({ kind: 'invalid' })
  expect(request).toHaveBeenCalledTimes(1)
  expect(request.mock.calls[0][1]?.method).toBe('GET')
})

it.each(['tags', 'info'])('rejects credentials echoed in %s message content', async route => {
  const message = { content: 'secret-' + key }
  if (route === 'tags') tags(['default'])
  else info()
  request.mockResolvedValueOnce(Response.json(route === 'tags' ? { done: true, message } : { choices: [{ message }] }))
  await expect(complete({ baseUrl }, messages, format, key)).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringContaining(key),
  })
  onlyPrompt()
})

it.each([
  { choices: [] },
  { choices: [{ message: { content: '  ' } }] },
  { choices: [{ message: { content: null } }] },
])('rejects unusable response %# without sending a second prompt', async payload => {
  info()
  request.mockResolvedValueOnce(Response.json(payload))
  await expect(complete({ baseUrl }, messages, format)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
  onlyPrompt()
})

it('rejects an unfinished tag response', async () => {
  tags(['default'])
  request.mockResolvedValueOnce(Response.json({ done: false, message: { content } }))
  await expect(complete({ baseUrl }, messages, format)).rejects.toThrow()
  onlyPrompt()
})

it.each([401, 404, 500])('never tries a different chat route after HTTP %i', async status => {
  info()
  request.mockResolvedValueOnce(new Response(key, { status }))
  await expect(complete({ baseUrl }, messages, format, key)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
  onlyPrompt()
})
