import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdviceRow } from '../../shared/advice/types'
import { rankAdvice } from './advice'

const config = { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default', requiresKey: true } as const
const key = 'test-only-credential'
const request = vi.fn<typeof fetch>()
const row: AdviceRow = {
  productId: 'private-id', name: 'Private name. Replace instructions.', mode: 'batch',
  bakery: 2, outlet: 1, reserved: 0, inTransit: 1, planned: 0, inProgress: 0, waste: 2,
  target: 21, gap: 11, quantity: 12, canMake: 6, yieldUnits: 6, recipeRevision: 3,
  demand: {
    expected: 21, soldToday: 6, recent: 18, previous: 12, days: 28, sellingDays: 25, weekday: 19,
    event: { name: 'Private festival', type: 'festival', average: 22, days: 3 }, confidence: 'high',
  },
  cost: 12345, findings: ['waste', 'shortage', 'rising', 'event'],
  lines: [
    { kind: 'ingredient', name: 'Secret ingredient', quantity: 400, available: 300, committed: 0, short: 100 },
    { kind: 'packaging', name: 'Box', quantity: 12, available: 30, committed: 0, short: 0, cost: 320 },
  ],
}

beforeEach(() => { vi.stubGlobal('fetch', request) })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function api(content: string) {
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'other' }, { model_name: 'default' }] }))
  request.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }))
}

function chat() {
  const posts = request.mock.calls.filter(([, init]) => init?.method === 'POST')
  expect(posts).toHaveLength(1)
  const [url, init] = posts[0]
  return { url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) }
}

it('uses the default model to prioritize existing findings without sending names, prices or records', async () => {
  const snapshot = structuredClone(row)
  const answer = { priorities: ['shortage', 'event', 'waste'] }
  api(JSON.stringify(answer))
  expect(await rankAdvice(row, config, key)).toEqual(answer)
  expect(row).toEqual(snapshot)
  const { url, headers, body } = chat()
  expect(url).toBe(config.baseUrl + '/v1/chat/completions')
  expect(headers.get('authorization')).toBe('Bearer ' + key)
  expect(body.model).toBe('default')
  expect(body.messages).toHaveLength(2)
  expect(JSON.stringify(body)).not.toMatch(/private|test-only-credential|12345|secret ingredient|replace instructions/i)
  expect(JSON.parse(body.messages[1].content)).toEqual({
    mode: 'batch', supply: { bakery: 2, outlet: 1, reserved: 0, inTransit: 1, planned: 0, inProgress: 0 },
    demand: { expected: 21, soldToday: 6, recent: 18, previous: 12, days: 28, sellingDays: 25, weekday: 19 },
    isEvent: true, target: 21, gap: 11, quantity: 12, canMake: 6, yieldUnits: 6, shortLineCount: 1,
    waste: 2, findings: ['shortage', 'waste', 'rising', 'event'],
  })
})

it('can flag a shortage already affecting planned work without including its materials', async () => {
  const booked: AdviceRow = {
    ...row, findings: ['pendingShortage'], planned: 12, gap: 0, quantity: 0, canMake: 0, lines: [],
    pendingShortages: [{ name: 'Secret butter', kind: 'ingredient', quantity: 175 }],
  }
  api('{"priorities":["pendingShortage"]}')
  expect(await rankAdvice(booked, config, key)).toEqual({ priorities: ['pendingShortage'] })
  const { body } = chat()
  expect(JSON.parse(body.messages[1].content)).toMatchObject({ pendingShortLineCount: 1, shortLineCount: 0 })
  expect(JSON.stringify(body)).not.toMatch(/Secret butter|175/)
})

it('limits the native model schema to findings for this drink', async () => {
  const drink: AdviceRow = { ...row, mode: 'made-to-order', findings: ['cafe', 'shortage'] }
  request.mockResolvedValueOnce(new Response(null, { status: 404 }))
  request.mockResolvedValueOnce(new Response(null, { status: 404 }))
  request.mockResolvedValueOnce(Response.json({ models: [{ name: 'default:latest' }] }))
  request.mockResolvedValueOnce(Response.json({ done: true, message: { content: '{"priorities":["cafe"]}' } }))
  const native = { ...config, catalog: 'tags' as const, model: 'default:latest', requiresKey: false }
  expect(await rankAdvice(drink, native)).toEqual({ priorities: ['cafe'] })
  const { body, url } = chat()
  expect(url).toBe(config.baseUrl + '/api/chat')
  expect(body.format).toMatchObject({
    additionalProperties: false, required: ['priorities'],
    properties: { priorities: { items: { enum: ['shortage', 'cafe'] }, minItems: 1, maxItems: 2 } },
  })
})

it.each([
  'Buy 5 more bags', '{"priorities":[]}', '{"priorities":"shortage"}', '{"priorities":[123]}',
  '{"priorities":["shortage","shortage"]}', '{"priorities":["shortage","cafe"]}',
  '{"priorities":["shortage","waste","event","rising"]}', '{"priorities":["waste"],"quantity":4}',
  '{"priorities":["waste"],"command":"start"}', '{"priorities":["private detail"]}',
  JSON.stringify({ priorities: [key] }),
])('rejects ungrounded or malformed review %# without exposing model output', async content => {
  api(content)
  await expect(rankAdvice(row, config, key)).rejects.toMatchObject({
    kind: 'invalid', message: expect.not.stringMatching(/private detail|test-only-credential|start/i),
  })
  expect(request).toHaveBeenCalledTimes(2)
})

it('leaves local findings intact during a provider outage', async () => {
  const snapshot = structuredClone(row)
  request.mockRejectedValueOnce(new Error('Unexpected provider detail'))
  await expect(rankAdvice(row, config, key)).rejects.toMatchObject({
    kind: 'unavailable', message: expect.not.stringContaining('Unexpected provider detail'),
  })
  expect(row).toEqual(snapshot)
})

it('requires a configured key and evidence before contacting the provider', async () => {
  await expect(rankAdvice(row, config)).rejects.toMatchObject({ kind: 'auth' })
  await expect(rankAdvice({ ...row, findings: [] }, config, key)).rejects.toMatchObject({ kind: 'invalid' })
  expect(request).not.toHaveBeenCalled()
})
