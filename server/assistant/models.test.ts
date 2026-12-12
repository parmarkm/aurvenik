import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listLocalModels } from './index'

const origin = 'http://localhost:11434/'
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('lists each usable local tag once in server order', async () => {
  request.mockResolvedValueOnce(Response.json({ models: [
    { name: 'llama3.2:3b', model: 'llama3.2:3b', size: 4_000_000_000 },
    { name: 'hosted', remote_host: 'https://example.com' },
    { name: 'alias', remote_model: 'large' },
    { name: 'another-alias', model: 'large:cloud' },
    { name: 'test:cloud' },
    { name: 'test:8b-cloud' },
    { name: '' },
    { name: 'a'.repeat(1024) },
    { name: 'llama3.2:3b' },
    { name: 'gemma3:4b' },
  ] }))
  await expect(listLocalModels(origin)).resolves.toEqual(['llama3.2:3b', 'gemma3:4b'])
  expect(request).toHaveBeenCalledExactlyOnceWith(
    new URL('/api/tags', origin),
    expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
  )
})

it('distinguishes an empty local model list from an unavailable server', async () => {
  request.mockResolvedValueOnce(Response.json({ models: [] }))
  await expect(listLocalModels('https://192.168.10.2:11434')).resolves.toEqual([])
})

it.each([
  'invalid', 'https://example.com', 'file:///tmp', 'http://user:pass@localhost',
  'http://127.0.0.1/api/tags', 'http://192.168.1.22?query', 'https://[::1]/#fragment',
])('rejects invalid address %s before making a request', async (address) => {
  await expect(listLocalModels(address)).rejects.toMatchObject({ statusCode: 400 })
  expect(request).not.toHaveBeenCalled()
})

it.each([
  new Response('unexpected diagnostics', { status: 500 }),
  new Response('broken response'),
  Response.json({ error: 'missing model list' }),
  Response.json({ models: 'invalid' }),
  Response.json({ models: [{ name: 12 }] }),
])('hides invalid server responses %#', async (result) => {
  request.mockResolvedValueOnce(result)
  await expect(listLocalModels(origin)).rejects.toMatchObject({
    statusCode: 503, message: 'The local assistant is unavailable.',
  })
})

it('returns a safe error on a timeout without a second request', async () => {
  request.mockRejectedValueOnce(new DOMException('internal details', 'TimeoutError'))
  await expect(listLocalModels(origin)).rejects.toMatchObject({
    statusCode: 503, message: 'The local assistant is unavailable.',
  })
  expect(request).toHaveBeenCalledTimes(1)
})
