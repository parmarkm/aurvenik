import { reviewed, stockCoffee } from '../tests/cleared-sale'
import { randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test, vi } from 'vitest'
import { activityPrompt } from '../shared/activity'
import { defaultSettings } from '../shared/settings'
import { buildApp } from './app'
import { openBakeryFixture } from '../tests/bakery-store'
import { openStore } from './store'

const password = randomUUID()
const salt = Buffer.alloc(16, 9)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const now = '2026-12-14T06:00:00.000Z'
const clock = () => new Date(now)
const sale = () => ({ operationId: randomUUID(), service: 'Dine in' as const, items: [{ productId: 'coffee', quantity: 1 }] })

async function fixture() {
  const store = await openStore(undefined, clock)
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' }, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier }, { username: 'sam', role: 'cashier', verifier },
  ] })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close(); await store.close() })
  async function login(username: string) {
    const session = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(session.statusCode).toBe(200)
    const headers = { cookie: String(session.headers['set-cookie']).split(';')[0] }
    return {
      get: (url = '/api/activity') => app.inject({ url, headers }),
      pay: (payload: ReturnType<typeof sale>) => app.inject({ method: 'POST', url: '/api/checkout', headers, payload }),
      ask: (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', headers, payload: { prompt } }),
    }
  }
  return { app, store, owner: await login('owner'), sam: await login('sam') }
}

test('two sessions and simultaneous retries keep the authenticated actor and record each cash sale exactly once', async () => {
  const { app, sam, owner, store } = await fixture()
  await stockCoffee(store, 2)
  const a = await reviewed(store, sale(), 'sam')
  const b = await reviewed(store, sale(), 'owner')
  const results = await Promise.all([sam.pay(a), owner.pay(b), sam.pay(a)])
  for (const response of results) expect(response.statusCode).toBe(200)
  expect((await sam.pay({ ...a, items: [{ productId: 'coffee', quantity: 2 }] })).statusCode).toBe(409)
  expect((await app.inject('/api/activity')).statusCode).toBe(401)
  expect((await sam.get()).statusCode).toBe(403)
  const first = (await owner.get()).json()
  expect(first.events.filter((row: { action: string }) => row.action === 'Cash sale')).toHaveLength(2)
  expect(first.events).toEqual(expect.arrayContaining([
    expect.objectContaining({ actor: 'sam', at: now, action: 'Cash sale', links: expect.arrayContaining([a.operationId]) }),
    expect.objectContaining({ actor: 'owner', at: now, action: 'Cash sale', links: expect.arrayContaining([b.operationId]) }),
  ]))
  expect((await owner.get()).json()).toEqual(first)
  expect((await owner.get('/api/activity?search=by%20sam')).json().events).toHaveLength(2)
  expect((await owner.get('/api/activity?before=-1')).statusCode).toBe(400)
  expect((await owner.get('/api/activity?search=%25')).json().events).toEqual([])
}, 30_000)

test('audit reads only route locally, in full, for signed-in admins', async () => {
  const { owner, sam } = await fixture()
  const inference = vi.fn()
  vi.stubGlobal('fetch', inference)
  const text = 'Show activity for batch 1'
  expect(activityPrompt(text)).toEqual({ search: 'batch #1' })
  expect(activityPrompt('Open audit trail for receipt #005')).toEqual({ search: 'receipt #5' })
  expect((await owner.ask(text)).json()).toEqual({ task: 'activity' })
  expect((await sam.ask(text)).statusCode).toBe(403)
  expect((await owner.ask(text + ' and delete it')).statusCode).toBe(422)
  expect(inference).not.toHaveBeenCalled()
}, 30_000)

test('the batch timeline survives restart and never stores the photo, credentials, hold name or raw settings', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'activity-test-'))
  let store = await openBakeryFixture(dir, clock)
  onTestFinished(async () => { await store.close(); await rm(dir, { recursive: true, force: true }) })
  const batch = await store.batches.save({ operationId: randomUUID(), productId: 'bread', menuRevision: 0,
    recipeRevision: 1, manufactured: '2026-12-14', days: 7, quantity: 10 })
  await store.batches.complete(batch.number, 10)
  const movement = { quantity: 7, operationId: randomUUID() }
  await store.batches.dispatch(batch.number, movement)
  await store.batches.dispatch(batch.number, movement)
  await store.batches.receive(batch.number, { quantity: 7, operationId: randomUUID() })
  const damage = { operationId: randomUUID(), quantity: 1, reason: password, photo: password }
  await store.waste.report(batch.number, 'outlet', damage, 'sam')
  await store.waste.decide(batch.number, damage.operationId, 'approved', 'owner')
  await store.holds.hold({ ...sale(), menuRevision: 0, label: password.slice(0, 10) })
  await store.settings.write('general', { ...defaultSettings.general, businessName: password })
  await store.close()
  store = await openStore(dir, clock)
  const timeline = await store.activity.read({ search: 'batch #1' })
  expect(timeline.events.map(row => row.action)).toEqual(['Disposal approved', 'Waste reported', 'Received at outlet',
    'Dispatched from bakery', 'Output confirmed', 'Materials used', 'Batch planned'])
  expect(JSON.stringify(await store.activity.read({ search: '' }))).not.toContain(password.slice(0, 10))
}, 60_000)
