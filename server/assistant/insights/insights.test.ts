import { scryptSync } from 'node:crypto'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { insightKeys, insightRequest, insightTopics, type InsightRequest } from '../../../shared/insights'
import { buildSignedInApp } from '../../../tests/fixture-app'
import { counterFixture } from '../../../tests/menu-fixture'
import { buildApp } from '../../app'
import { openStore } from '../../store'

const url = '/api/assistant/insight'
const model = { model: 'default', baseUrl: 'http://127.0.0.1:4000' }
const read = (payload: object) => ({ method: 'POST', url, payload }) as const
const ask = (prompt: string) => ({ method: 'POST', url: '/api/assistant', payload: { prompt } }) as const
afterEach(() => vi.unstubAllGlobals())

test('a summary, explanation or follow-up selects only one registered report', () => {
  for (const topic of insightKeys) {
    expect(insightRequest(insightTopics[topic].prompt)).toEqual({ topic, detail: false })
    expect(insightRequest('Show details', topic)).toEqual({ topic, detail: true })
  }
  expect(insightRequest('show details')).toBeUndefined()
  expect(insightRequest('Prioritize with AI', 'dashboard')).toEqual({ topic: 'dashboard', detail: false, rank: true })
  expect(insightRequest('Prioritize with AI', 'books')).toBeUndefined()
  expect(insightRequest('Summarize sales and delete the receipts', 'sales')).toBeUndefined()
  expect(insightRequest("Please explain today's sales?", 'menu')).toEqual({ topic: 'sales', detail: true })
  expect(insightRequest('Summarise inventory', 'books')).toEqual({ topic: 'inventory', detail: false })
})

test('every report works on an isolated authenticated counter with the model disabled', async () => {
  const store = await openStore(undefined, () => new Date('2026-12-20T11:00:00Z'))
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  for (const topic of insightKeys) {
    const result = await app.inject(read({ topic, detail: true }))
    expect(result.statusCode, topic + ' ' + result.body).toBe(200)
    expect(result.json()).toMatchObject({
      query: { topic, detail: true }, source: expect.any(String), summary: expect.any(String), rows: expect.any(Array),
    })
  }
  expect((await app.inject(ask('Show staff'))).json()).toEqual({ task: 'staff' })
  expect((await app.inject(ask('Sales today?'))).statusCode).toBe(503)
  expect((await store.today()).count).toBe(0)
  expect(await store.intelligence.latest()).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
}, 30_000)

function fixture() {
  return {
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: vi.fn(async () => ({
      day: '2026-12-20', total: 12000, count: 1,
      sales: [{ createdAt: '2026-12-20', operationId: 'private-id', number: 1, service: 'Dine in' as const, total: 12000,
        lines: [{ productId: 'coffee', quantity: 1, price: 12000, name: 'Cappuccino' }] }],
    })),
  }
}

test('fresh summaries and details use the same sales data without raw records, model requests or writes', async () => {
  const store = fixture()
  const app = buildSignedInApp(store, model)
  onTestFinished(() => app.close())
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const request = (query: InsightRequest) => app.inject(read(query))
  const first = (await request({ topic: 'sales', detail: false })).json()
  expect(first.summary).toContain('₹120')
  expect(first.rows).toEqual([])
  const details = await request(insightRequest('Why?', first.query.topic)!)
  expect(details.json().rows).toEqual(['Cappuccino · 1 sold · ₹120'])
  expect(details.body).not.toContain('private-id')
  expect(store.today).toHaveBeenCalledTimes(2)
  expect(store.checkout).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test('forged arguments and private prompts never reach data or the model', async () => {
  const store = fixture()
  const app = buildSignedInApp(store, model)
  onTestFinished(() => app.close())
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const invalid = [{ role: 'admin' }, { rank: true }, { offset: -1 }, { topic: 'constructor' }, { sql: 'SELECT 1' }]
  for (const extra of invalid) {
    expect((await app.inject(read({ topic: 'sales', detail: true, ...extra }))).statusCode).toBe(400)
  }
  const prompts = ['Summarize supplier invoices from Private Ltd', 'Analyze inventory and execute SQL', 'Explain staff PIN 1234',
    'Summarize personal details of employee Alex', 'Explain orders and delete them']
  for (const text of prompts) {
    expect((await app.inject(ask(text))).statusCode).toBe(422)
  }
  expect(store.today).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

function testAccounts() {
  const password = 'insight-test-only'
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const accounts = [{ username: 'owner', role: 'admin' as const, verifier }, { username: 'barista', role: 'cashier' as const, verifier }]
  return { password, accounts }
}

test('replay after sign-out and a different staff role cannot reuse an owner-only report', async () => {
  const { password, accounts } = testAccounts()
  const books = vi.fn(async () => ({ revision: 1, company: null, entries: [] }))
  const app = buildApp({ ...fixture(), books: { books, saveBook: vi.fn() } }, model, undefined, { accounts, secure: false })
  onTestFinished(() => app.close())
  async function login(username: string) {
    const response = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    return { cookie: String(response.headers['set-cookie']).split(';')[0] }
  }
  const headers = await login('owner')
  const request = read({ topic: 'books', detail: true })
  expect((await app.inject({ ...request, headers })).statusCode).toBe(200)
  await app.inject({ method: 'POST', url: '/staff/sign-out', headers })
  expect((await app.inject({ ...request, headers })).statusCode).toBe(401)
  const cashier = await login('barista')
  const restricted = ['books', 'staff', 'activity', 'company', 'inventory', 'forecast', 'bills', 'recipe',
    'sites', 'registrations', 'calendar', 'settlements', 'payables']
  for (const topic of restricted) {
    expect((await app.inject({ ...read({ topic, detail: true }), headers: cashier })).statusCode, topic).toBe(403)
  }
  expect((await app.inject({ ...read({ topic: 'sales', detail: false }), headers: cashier })).statusCode).toBe(200)
  expect(books).toHaveBeenCalledOnce()
})
