import { afterEach, expect, test, vi } from 'vitest'
import { priorities } from './rank'
import type { Evidence } from './evidence'

const evidence: Evidence = {
  source: 'Private name', summary: 'Sales ₹5,000', rows: ['Private supplier'],
  signals: { transit: 5, expired: 1, reviews: 0 },
}
const currentAI = async () => ({ enabled: true, model: 'default', baseUrl: 'http://127.0.0.1:4000' })
const keys = { read: vi.fn() }
const connection = { currentAI, keys }
const local = ['Expired batches still in stock · 1', 'Units in transit · 5']

afterEach(() => vi.unstubAllGlobals())

test('prioritization is opt-in and sends only bounded identifiers and counts to the configured model', async () => {
  const fetch = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(async () =>
    Response.json({ done: true, message: { content: '{"order":["transit","expired"]}' } }))
  vi.stubGlobal('fetch', fetch)
  expect(await priorities(evidence, false, connection)).toEqual({ priorities: local, ranking: 'available' })
  expect(fetch).not.toHaveBeenCalled()
  expect(await priorities(evidence, true, connection)).toEqual({ priorities: [...local].reverse(), ranking: 'model' })
  expect(fetch).toHaveBeenCalledOnce()
  const data = JSON.parse(String(fetch.mock.calls[0][1].body))
  expect(data.model).toBe('default')
  expect(JSON.parse(data.messages[1].content)).toEqual([{ id: 'expired', count: 1 }, { id: 'transit', count: 5 }])
  expect(JSON.stringify(data)).not.toMatch(/Private|₹/)
})

test.each([
  '{"order":["transit","transit"]}', '{"order":["expired"]}', '{"order":["stock","expired"]}',
  '{"order":["transit","expired"],"sql":"SELECT 1"}', 'free text', '',
])('rejects invented or incomplete analysis and retains all local results for %s', async content => {
  vi.stubGlobal('fetch', async () => Response.json({ done: true, message: { content } }))
  expect(await priorities(evidence, true, connection)).toEqual({ priorities: local, ranking: 'fallback' })
})

test('a disconnected model leaves the evidence intact', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('offline') })
  expect(await priorities(evidence, true, connection)).toEqual({ priorities: local, ranking: 'fallback' })
})
