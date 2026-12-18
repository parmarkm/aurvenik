import { randomUUID } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { buildApp } from './app'
import { openStore } from './store'

type App = ReturnType<typeof buildApp>
type Headers = { cookie: string }

function helpers(app: App) {
  const password = randomUUID()
  const staff = (username: string, role: string, revision: number) => ({
    username, role, revision, operationId: randomUUID(), active: true, password,
  })
  const login = async (username: string) => {
    const res = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(res.statusCode).toBe(200)
    return { cookie: String(res.headers['set-cookie']).split(';')[0] }
  }
  const endpoint = { url: '/api/staff', method: 'PUT' } as const
  return { staff, login, endpoint, password }
}

async function verifyChef(app: App, chef: Headers) {
  for (const url of ['/api/staff', '/api/sales/today', '/api/holds', '/api/closing']) {
    expect((await app.inject({ url, headers: chef })).statusCode).toBe(403)
  }
  const dashboard = await app.inject({ url: '/api/dashboard', headers: chef })
  expect(dashboard.statusCode).toBe(200)
  expect(dashboard.json()).not.toHaveProperty('sales')
  expect(dashboard.json()).toHaveProperty('materials', { pending: 0, shortages: 0, alerts: expect.any(Number) })
  const approval = { action: 'approve', operationId: randomUUID(), revision: 'v1', reportId: randomUUID() }
  const forbidden = await app.inject({ method: 'PUT', url: '/api/inventory', headers: chef, payload: approval })
  expect(forbidden.statusCode).toBe(403)
}

async function verifyPrivateProposals(app: App, headers: Headers) {
  const details = {
    order: { basket: { service: 'Takeaway', items: [] } },
    menu: { revision: 0 },
    batch: {}, recipe: {}, hold: {},
  }
  for (const [path, input] of Object.entries(details)) {
    const payload = { prompt: 'Add one tea, passcode 1234', ...input }
    const response = await app.inject({ url: '/api/assistant/' + path, method: 'POST', payload, headers })
    expect(response.statusCode, path).toBe(422)
  }
}

async function verifyAssistant(app: App, headers: Headers, chef: Headers) {
  const fetch = vi.fn(async () => Response.json({ done: true, message: { content: '{"operation":"sales.today"}' } }))
  vi.stubGlobal('fetch', fetch)
  const ask = (prompt: string, role = headers) => app.inject({ url: '/api/assistant', method: 'POST', payload: { prompt }, headers: role })
  expect((await ask('Create cashier sam')).json()).toEqual({ task: 'staff' })
  expect((await ask('Create cashier sam', chef)).statusCode).toBe(403)
  expect((await ask('Create cashier sam password sample-secret')).statusCode).toBe(422)
  expect((await ask('Reset password for sam')).json()).toEqual({ task: 'staff' })
  expect((await ask('Please change cashier Lee’s PIN to sample-value')).statusCode).toBe(422)
  expect((await ask('My pass code is 1234')).statusCode).toBe(422)
  await verifyPrivateProposals(app, headers)
  expect(fetch).not.toHaveBeenCalled()
  expect((await ask('What are today’s sales?', chef)).statusCode).toBe(403)
  return ask
}

async function startShift(app: App, fixture: ReturnType<typeof helpers>) {
  const { staff, login, endpoint, password } = fixture
  const payload = { operationId: randomUUID(), username: 'owner', password }
  const first = await app.inject({ method: 'POST', url: '/staff/setup', payload })
  expect(first.statusCode).toBe(200)
  expect(first.body).not.toContain(password)
  expect((await app.inject('/api/menu')).statusCode).toBe(401)
  const headers = await login('owner')
  const save = { ...endpoint, headers, payload: staff('baker', 'chef', 1) }
  expect((await app.inject(save)).statusCode).toBe(200)
  const chef = await login('baker')
  await app.inject(save)
  return { headers, chef }
}

test('owner setup enforces access for direct and prompted operations', async () => {
  const store = await openStore()
  const app = buildApp(store, { baseUrl: 'http://localhost:11434', model: 'demo' })
  const fixture = helpers(app)
  const { staff, login, endpoint } = fixture
  try {
    const { headers, chef } = await startShift(app, fixture)
    await verifyChef(app, chef)
    const ask = await verifyAssistant(app, headers, chef)
    expect((await app.inject({ ...endpoint, headers, payload: staff('baker', 'cashier', 2) })).statusCode).toBe(200)
    expect((await app.inject({ url: '/api/menu', headers: chef })).statusCode).toBe(401)
    const cashier = await login('baker')
    expect((await app.inject({ url: '/api/inventory', headers: cashier })).statusCode).toBe(403)
    expect((await app.inject({ url: '/api/dashboard', headers: cashier })).json()).not.toHaveProperty('materials')
    expect((await ask('Show material stock', cashier)).statusCode).toBe(403)
    const close = await app.inject({ url: '/api/closing', headers })
    expect(close.json().accounts).toEqual(['owner', 'baker'])
  } finally { vi.unstubAllGlobals(); await app.close(); await store.close() }
}, 60000)
