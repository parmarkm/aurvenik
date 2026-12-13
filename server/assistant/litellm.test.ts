import { homedir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GatewayError, gatewayCompletion, listGatewayModels } from './litellm'

const readKey = vi.hoisted(() => vi.fn<() => Promise<string>>())
vi.mock('node:fs/promises', () => ({ readFile: readKey }))

const request = vi.fn<typeof fetch>()
const origin = 'http://127.0.0.1:4000'
const model = 'qwen2.5:7b'
const messages = [{ role: 'user', content: 'What are today’s sales?' }]
const key = 'test-token-only'
const secret = 'private-provider-detail'
const settings = { max_input_tokens: 32768, provider: secret }

beforeEach(() => {
  readKey.mockResolvedValue(key + '\n')
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('returns only unique model names and available token limits, never provider metadata', async () => {
  const names = ['llama3.2:1b', 'qwen2.5-coder-14b', model, 'gpt-oss-20b', 'default']
  const data = [
    { model_name: names[0], litellm_params: { api_key: secret } },
    { model_name: names[1], model_info: { max_tokens: null } },
    ...names.slice(2).map(model_name => ({ model_name, model_info: settings })),
    { model_name: model }, { model_name: 'remote:cloud' }, { model_name: 'bad name' },
  ]
  request.mockResolvedValueOnce(Response.json({ data, secret }))
  await expect(listGatewayModels()).resolves.toStrictEqual({
    models: names,
    limits: names.slice(2).map(name => ({ name, maxInputTokens: 32768 })),
  })
  expect(readKey).toHaveBeenCalledExactlyOnceWith(join(homedir(), '.config', 'ai-stack', 'lan-litellm-key'), 'utf8')
  expect(request).toHaveBeenCalledExactlyOnceWith(new URL('/model/info', origin), {
    method: 'GET', headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal: expect.any(AbortSignal),
  })
})

it('keeps valid maximum token counts and ignores malformed optional limits', async () => {
  const data = [{ model_name: model, model_info: { max_tokens: 1024, max_input_tokens: secret } }]
  request.mockResolvedValueOnce(Response.json({ data }))
  await expect(listGatewayModels()).resolves.toStrictEqual({
    models: [model], limits: [{ name: model, maxTokens: 1024 }],
  })
})

it('uses default even when a named model appears first and reads the rotated key', async () => {
  const content = '{"operation":"sales.today"}'
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: model }, { model_name: 'default' }] }))
  request.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }], metadata: secret }))
  await listGatewayModels()
  readKey.mockResolvedValueOnce('new-token')
  await expect(gatewayCompletion(messages)).resolves.toEqual(content)
  expect(readKey).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenLastCalledWith(new URL('/v1/chat/completions', origin), {
    method: 'POST', redirect: 'error', signal: expect.any(AbortSignal),
    headers: { Authorization: 'Bearer new-token', 'Content-Type': 'application/json' },
    body: expect.any(String),
  })
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toStrictEqual({
    model: 'default', messages, response_format: { type: 'json_object' }, stream: false, temperature: 0,
  })
})

it.each(['', ' \n', 'line1\nline2', null])('refuses a missing or malformed key %#', async value => {
  if (value === null) readKey.mockRejectedValueOnce(new Error(secret))
  else readKey.mockResolvedValueOnce(value)
  await expect(listGatewayModels()).rejects.toThrow(/LiteLLM key file/)
  expect(request).not.toHaveBeenCalled()
})

it('never retries a failing default route with a named model', async () => {
  request.mockResolvedValueOnce(new Response(secret, { status: 404 }))
  await expect(gatewayCompletion(messages)).rejects.toThrow(GatewayError)
  expect(request).toHaveBeenCalledTimes(1)
  expect(JSON.parse(String(request.mock.calls[0][1]?.body)).model).toBe('default')
})

it.each([401, 403])('reports denied access without leaking diagnostics for HTTP %i', async status => {
  request.mockResolvedValueOnce(new Response(secret, { status }))
  await expect(listGatewayModels()).rejects.toMatchObject({
    message: 'LiteLLM denied access. Check the key and its model permissions.', statusCode: 503,
  })
})

it.each([
  new Response(secret, { status: 500 }),
  Response.redirect('https://example.com'),
  new Response(secret),
  Response.json({ data: 'broken' }),
  Response.json({ data: [{ model_name: key }] }),
])('fails safely without a retry on invalid gateway response %#', async response => {
  request.mockResolvedValueOnce(response)
  await expect(listGatewayModels()).rejects.toMatchObject({
    statusCode: 503, message: expect.not.stringMatching(/private-provider-detail|test-token-only/),
  })
  expect(request).toHaveBeenCalledTimes(1)
})

it.each([
  { choices: [] },
  { choices: [{ message: { content: ' ' } }] },
  { choices: [{ message: { content: key } }] },
])(
  'rejects unusable completion content %#', async payload => {
    request.mockResolvedValueOnce(Response.json(payload))
    await expect(gatewayCompletion(messages)).rejects.toThrow(GatewayError)
  },
)

it.each([
  [new DOMException(secret, 'TimeoutError'), 'LiteLLM timed out. Check that the gateway and model are ready.'],
  [new TypeError(secret), 'Couldn’t reach LiteLLM. Check that it is running on port 4000.'],
])('reports network failure %# without leaking the original exception', async (error, message) => {
  request.mockRejectedValueOnce(error)
  await expect(gatewayCompletion(messages)).rejects.toMatchObject({ message })
  expect(request).toHaveBeenCalledTimes(1)
})
