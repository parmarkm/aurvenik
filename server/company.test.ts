import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { companyInputSchema } from '../shared/company'
import { staffRoles } from '../shared/staff'
import { buildApp } from './app'
import { openStore } from './store'

const password = randomUUID()
const salt = Buffer.alloc(16, 7)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const now = '2026-12-19T09:00:00.000Z'
const url = '/api/company'
const proposal = () => ({
  id: randomUUID(), legalName: '  Example’s Foods (P) Limited  ', companyType: 'private-limited', expected: null,
})

async function fixture() {
  const store = await openStore(undefined, () => new Date(now))
  const accounts = staffRoles.map(role => ({ role, username: role, verifier }))
  const app = buildApp(store, undefined, undefined, { secure: false, accounts })
  onTestFinished(async () => { await app.close(); await store.close() })
  async function login(username: string, headers?: Record<string, string>) {
    const session = await app.inject({
      method: 'POST', url: headers ? '/staff/switch' : '/staff/sign-in', headers, payload: { username, password },
    })
    expect(session.statusCode).toBe(200)
    return { cookie: String(session.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': session.json().context }
  }
  return { app, login, store }
}

test.each(['', '    ', 'A\nB', 'A\r', 'Name\u2028Limited', 'B\tC', 'a'.repeat(201)])(
  'rejects blank, multiple lines, controls and oversized names (%j)', legalName => {
    expect(companyInputSchema.safeParse({ ...proposal(), legalName }).success).toBe(false)
  })

test('only Owner can access the company and stale tabs cannot submit previous approvals', async () => {
  const { app, login, store } = await fixture()
  const payload = proposal()
  expect((await app.inject(url)).statusCode).toBe(401)
  const owner = await login('admin')
  const switched = await login('chef', owner)
  const stale = { ...owner, cookie: switched.cookie }
  for (const headers of [owner, stale]) {
    expect((await app.inject({ method: 'PUT', url, headers, payload })).statusCode).toBe(401)
  }
  for (const role of staffRoles.filter(role => role !== 'admin')) {
    const headers = await login(role)
    expect((await app.inject({ method: 'GET', url, headers })).statusCode).toBe(403)
    expect((await app.inject({ method: 'PUT', url, headers, payload })).statusCode).toBe(403)
  }
  expect(await store.company.read()).toBeNull()
  expect((await store.activity.read({ search: 'Legal company' })).events).toEqual([])
})

test('a company needs one explicit supported type and an expectation of no previous company', async () => {
  const { app, login } = await fixture()
  const headers = await login('admin')
  const invalid = [
    { companyType: undefined }, { companyType: 'partnership' }, { actor: 'admin' }, { legalName: ' ' },
    { id: 'untracked' }, { expected: undefined }, { expected: 1 }, { gstin: 'unknown' },
  ]
  for (const fields of invalid) {
    const response = await app.inject({ method: 'PUT', url, headers, payload: { ...proposal(), ...fields } })
    expect(response.statusCode).toBe(400)
  }
  expect((await app.inject({ url, headers })).json()).toBeNull()
})

test('parallel duplicate approvals and a lost reply produce one stable company ID and one audit', async () => {
  const { app, login, store } = await fixture()
  const headers = await login('admin')
  const payload = proposal()
  const put = (body: typeof payload) => app.inject({ method: 'PUT', url, headers, payload: body })
  const [first, second] = await Promise.all([put(payload), put(payload)])
  expect([first.statusCode, second.statusCode]).toEqual([200, 200])
  const saved = second.json()
  expect(saved).toEqual({
    id: expect.any(String), createdAt: now, companyType: 'private-limited', legalName: payload.legalName.trim(),
  })
  expect(saved.id).not.toBe(payload.id)
  expect(first.json()).toEqual(saved)
  expect((await put({ ...payload, legalName: saved.legalName })).json()).toEqual(saved)
  expect((await put({ ...payload, legalName: 'Replacement' })).statusCode).toBe(409)
  expect((await put(proposal())).statusCode).toBe(409)
  await expect(store.company.create(companyInputSchema.parse(payload), 'different-owner')).rejects.toMatchObject({ statusCode: 409 })
  expect((await app.inject({ url, headers })).json()).toEqual(saved)
  const log = await store.activity.read({ search: payload.id })
  expect(log.events).toMatchObject([{ action: 'Legal company created', actor: 'admin', at: now, links: [payload.id, saved.id] }])
})

test('two distinct proposals race without overwriting or duplicating the initial company', async () => {
  const { store } = await fixture()
  const commands = [proposal(), { ...proposal(), legalName: 'Another company' }].map(input => companyInputSchema.parse(input))
  const results = await Promise.allSettled(commands.map(input => store.company.create(input, 'owner')))
  const [success, ...extra] = results.filter(result => result.status === 'fulfilled')
  expect(extra).toEqual([])
  expect(results.find(result => result.status === 'rejected')?.reason).toMatchObject({ statusCode: 409 })
  expect(await store.company.read()).toEqual(success.value)
  expect((await store.activity.read({ search: 'Legal company created' })).events).toHaveLength(1)
})
