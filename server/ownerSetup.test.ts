import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from './app'
import { openStore } from './store'

const password = randomUUID()
const owner = { username: 'owner', password }
const barista = { username: 'sam', password: randomUUID() }
const setup = () => ({ method: 'POST', url: '/staff/setup', payload: { ...owner, operationId: randomUUID() } } as const)
type App = ReturnType<typeof buildApp>
type Headers = ReturnType<typeof session>

async function fixture() {
  const store = await openStore()
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  return { app, store }
}

function session(response: { headers: { 'set-cookie'?: string | string[] }; json(): { context: string } }) {
  const cookie = String(response.headers['set-cookie']).split(';')[0]
  const context = response.json().context
  expect(cookie).toMatch(/^aurvenik_staff=[a-f0-9]{64}$/)
  expect(context).toBeTruthy()
  expect(cookie).not.toContain(context)
  return { cookie, 'x-aurvenik-session': context, 'sec-fetch-mode': 'cors' }
}

test('a new counter denies business data and only allows direct local setup', async () => {
  const { app } = await fixture()
  expect((await app.inject('/staff/session')).json()).toEqual({ required: true, setupRequired: true })
  const remote = await app.inject({ url: '/staff/session', remoteAddress: '192.168.0.8' })
  expect(remote.json()).toEqual({ required: true, setupRequired: true, setupLocalOnly: true })
  for (const url of ['/api/staff', '/api/menu', '/api/status', '/api/materials', '/api/activity', '/staff/switch-options']) {
    expect((await app.inject(url)).statusCode, url).toBe(401)
  }
  for (const url of ['/staff/switch', '/api/checkout', '/api/assistant']) {
    expect((await app.inject({ url, method: 'POST', payload: owner })).statusCode, url).toBe(401)
  }
  expect((await app.inject({ method: 'PUT', url: '/api/staff', payload: owner })).statusCode).toBe(401)
  const attempt = setup()
  for (const extra of [{ remoteAddress: '192.168.0.8' }, { headers: { host: 'remote.invalid' } },
    { headers: { 'x-forwarded-for': '192.168.0.8' } }, { headers: { 'sec-fetch-site': 'cross-site' } }]) {
    expect((await app.inject({ ...attempt, ...extra })).statusCode).toBe(403)
  }
  for (const extra of [{ username: 'local-demo' }, { password: 'short' }, { role: 'admin' }]) {
    expect((await app.inject({ ...attempt, payload: { ...attempt.payload, ...extra } })).statusCode).toBe(400)
  }
  expect((await app.inject('/staff/session')).json()).toEqual({ required: true, setupRequired: true })
}, 30_000)

test('concurrent setup and retries create one active owner with one authenticated session', async () => {
  const { app, store } = await fixture()
  const attempt = setup()
  const replies = await Promise.all([app.inject(attempt), app.inject(attempt)])
  expect(replies.map(reply => reply.statusCode).sort()).toEqual([200, 409])
  expect(replies.find(reply => reply.statusCode === 409)?.headers['set-cookie']).toBeUndefined()
  expect((await app.inject(setup())).statusCode).toBe(409)
  expect((await app.inject('/staff/session')).json()).toEqual({ required: true })
  const success = replies.find(reply => reply.statusCode === 200)!
  const headers = session(success)
  const user = { username: owner.username, role: 'admin' }
  expect(success.body).not.toContain(password)
  expect(success.json()).toEqual({ required: true, user, context: headers['x-aurvenik-session'] })
  expect((await app.inject({ url: '/staff/session', headers })).json()).toEqual(success.json())
  expect((await app.inject({ url: '/api/staff', headers })).json()).toMatchObject({ revision: 1, accounts: [{ ...user, active: true }] })
  const { events } = await store.activity.read({ search: '' })
  expect(events.map(event => [event.actor, event.action])).toEqual([['owner', 'Signed in'], ['owner', 'Staff access changed']])
  expect(events[0].transactionId).toBe(events[1].transactionId)
  expect(events[1].details).toBe('owner · Account created · admin active')
}, 30_000)

async function addAccounts(app: App, headers: Headers) {
  const add = async (data: object) => {
    const payload = { active: true, role: 'cashier', ...data, operationId: randomUUID() }
    const result = await app.inject({ method: 'PUT', url: '/api/staff', payload, headers })
    expect(result.statusCode).toBe(200)
  }
  await add({ ...barista, revision: 1 })
  await add({ username: 'former', password, revision: 2 })
  await add({ username: 'former', revision: 3, active: false })
  const options = await app.inject({ url: '/staff/switch-options', headers })
  expect(options.json()).toEqual([{ username: 'sam', role: 'cashier' }])
}

async function switchAccount(app: App, headers: Headers) {
  const change = (payload: object) => app.inject({ method: 'POST', url: '/staff/switch', headers, payload })
  for (const username of ['sam', 'former']) {
    const denied = await change({ username, password })
    expect(denied.statusCode).toBe(403)
    expect(denied.headers['set-cookie']).toBeUndefined()
  }
  expect((await app.inject({ url: '/api/staff', headers })).statusCode).toBe(200)
  const results = await Promise.all([change(barista), change(barista)])
  expect(results.map(result => result.statusCode).sort()).toEqual([200, 409])
  const current = session(results.find(result => result.statusCode === 200)!)
  expect(current.cookie).not.toBe(headers.cookie)
  expect((await app.inject({ url: '/api/staff', headers: current })).statusCode).toBe(403)
  expect((await app.inject({ url: '/api/menu', headers })).statusCode).toBe(401)
  return current
}

async function staleTab(app: App, current: Headers, previous: Headers) {
  const stale = { ...previous, cookie: current.cookie }
  for (const url of ['/api/menu', '/staff/switch-options']) {
    expect((await app.inject({ url, headers: stale })).statusCode).toBe(401)
  }
  for (const url of ['/api/checkout', '/staff/sign-out', '/staff/switch']) {
    const result = await app.inject({ method: 'POST', url, headers: stale, payload: owner })
    expect(result.statusCode).toBe(401)
    expect(result.headers['set-cookie']).toBeUndefined()
  }
  const signOut = { method: 'POST', url: '/staff/sign-out' } as const
  const missing = { cookie: current.cookie, 'sec-fetch-mode': 'cors' }
  expect((await app.inject({ ...signOut, headers: missing })).statusCode).toBe(401)
  expect((await app.inject({ url: '/api/menu', headers: current })).statusCode).toBe(200)
  expect((await app.inject({ ...signOut, headers: current })).json()).toEqual({ required: true })
  expect((await app.inject({ url: '/api/menu', headers: current })).statusCode).toBe(401)
}

test('switch requires target credentials, changes rights, revokes the previous session and records both identities', async () => {
  const { app, store } = await fixture()
  const headers = session(await app.inject(setup()))
  await addAccounts(app, headers)
  const current = await switchAccount(app, headers)
  await staleTab(app, current, headers)
  const login = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: owner })
  expect(login.statusCode).toBe(200)
  const { events } = await store.activity.read({ search: '' })
  expect(events.slice(0, 4)).toMatchObject([
    { actor: 'owner', action: 'Signed in' },
    { actor: 'sam', action: 'Signed out' },
    { actor: 'sam', action: 'Access denied', details: 'sam (cashier) · GET /api/staff' },
    { actor: 'sam', action: 'Switched account', details: 'owner (admin) → sam (cashier)', links: ['sam', 'owner'] },
  ])
  expect(events[4]).toMatchObject({ actor: 'owner', details: 'former · Access updated · cashier active → cashier disabled' })
  for (const secret of [password, barista.password, current.cookie.split('=')[1], current['x-aurvenik-session']]) {
    expect(JSON.stringify(events)).not.toContain(secret)
  }
}, 30_000)
