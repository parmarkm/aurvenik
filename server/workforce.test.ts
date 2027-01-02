import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { StaffRole } from '../shared/staff'
import type { Employee, WorkforceInput } from '../shared/workforce'
import { prepareSites } from '../tests/sites-fixture'
import { buildApp } from './app'
import { openStore } from './store'

type App = ReturnType<typeof buildApp>
type Store = Awaited<ReturnType<typeof openStore>>
const owner = 'fixture-owner'
const username = 'kitchen'
const path = '/api/staff/employees'
const employee: Employee = {
  code: 'EMP-7', name: 'Practice Name', job: 'Private job', username, active: true,
  duties: ['materialReceipt', 'dispatch', 'bakeryReview'],
}

async function directory(store: Store) {
  const passwords = { [owner]: randomUUID(), [username]: randomUUID(), barista: randomUUID() }
  await store.directory.setup({ username: owner, operationId: randomUUID(), password: passwords[owner] })
  await store.directory.save({ username, operationId: randomUUID(), active: true, revision: 1,
    role: 'executive-chef', password: passwords[username] }, owner)
  await store.directory.save({ username: 'barista', operationId: randomUUID(), active: true, revision: 2,
    role: 'cashier', password: passwords.barista }, owner)
  return passwords
}

async function login(app: App, username: string, password: string) {
  const auth = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  expect(auth.statusCode).toBe(200)
  const headers = { cookie: String(auth.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': auth.json().context }
  const get = (url: string) => app.inject({ url, headers })
  const put = (url: string, payload: object) => app.inject({ method: 'PUT', url, headers, payload })
  const head = () => app.inject({ method: 'HEAD', url: path, headers })
  const session = async () => (await get('/staff/session')).json()
  return { get, put, head, session }
}

async function practice() {
  const store = await openStore()
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const passwords = await directory(store)
  const enter = (user: keyof typeof passwords = username) => login(app, user, passwords[user])
  const admin = await enter(owner)
  const { company, bakery, cafe } = await prepareSites(store)
  const stamp = { directoryRevision: 3, companyId: company.id }
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  const bind = { id: randomUUID(), ...stamp, revision: 0, change: { kind: 'mapping', mapping } }
  const mapped = await admin.put(path, bind)
  expect(mapped.statusCode).toBe(200)
  expect(mapped.json()).toMatchObject({ ...bind, actor: owner, revision: 1 })
  const input: WorkforceInput = { ...stamp, id: randomUUID(), revision: 1, change: { kind: 'employee', employee } }
  const update = (role: StaffRole, revision: number, active = true) =>
    admin.put('/api/staff', { operationId: randomUUID(), username, role, revision, active })
  return { app, store, admin, enter, input, update }
}

test('OB-03D-S2 POS setup returns only site data and approval revisions to the Owner', async () => {
  const { app, store, admin, enter, input } = await practice()
  expect((await admin.put(path, input)).statusCode).toBe(200)
  const url = '/api/settings/pos'
  const response = await admin.get(url)
  const { company, sites, revision, mapping, directory } = await store.workforce.read()
  expect(response.statusCode).toBe(200)
  expect(response.headers['cache-control']).toBe('no-store')
  expect(response.json()).toEqual({ company, sites, revision, mapping, directoryRevision: directory.revision })
  expect(response.body).not.toMatch(/Practice Name|Private job|actor|accounts|password|verifier|history/)
  expect((await app.inject(url)).statusCode).toBe(401)
  expect((await admin.get(url + '?user=1')).statusCode).toBe(400)
  for (const member of [await enter(), await enter('barista')]) {
    const denied = await member.get(url)
    expect(denied.statusCode).toBe(403)
    expect(denied.body).not.toContain(sites[0].location)
  }
})

test('EMP-004 employee records and authority are private, with redacted approvals and refusal events', async () => {
  const { app, store, admin, enter, input } = await practice()
  const approval = await admin.put(path, input)
  expect(approval.statusCode).toBe(200)
  expect(approval.json()).toMatchObject({ ...input, revision: 2, actor: owner })
  const roster = await admin.get(path)
  expect(roster.json()).toEqual(await store.workforce.read())
  expect(roster.headers['cache-control']).toBe('no-store')
  expect(roster.body).not.toMatch(/verifier|password/)
  expect((await app.inject(path)).statusCode).toBe(401)
  expect((await app.inject({ url: path, method: 'PUT', payload: input })).statusCode).toBe(401)
  for (const member of [await enter(), await enter('barista')]) {
    for (const reply of [await member.get(path), await member.head(), await member.put(path, input)]) {
      expect(reply.statusCode).toBe(403)
      expect(reply.body).not.toContain(employee.name)
    }
  }
  const audit = await store.activity.read({ search: input.id })
  expect(audit.events).toMatchObject([{ actor: owner, action: 'Employee updated' }])
  const denials = await store.activity.read({ search: path })
  expect(denials.events.filter(event => event.action === 'Access denied')).toHaveLength(6)
  expect(JSON.stringify([audit, denials])).not.toMatch(/Practice Name|Private job|verifier|password/)
})

test('EMP-004,005 granting or clearing duties revokes prior sessions once, including when the first reply is lost', async () => {
  const { admin, enter, input, store } = await practice()
  const initial = await enter()
  const saved = await admin.put(path, input)
  expect(saved.statusCode).toBe(200)
  expect((await initial.get('/api/menu')).statusCode).toBe(401)
  const linked = await enter()
  expect((await linked.session()).scope).toEqual({
    blocked: false, dispatch: true, productReceipt: false, materialReceipt: true, review: ['bakery'],
  })
  expect((await admin.put(path, input)).json()).toEqual(saved.json())
  expect((await linked.get('/api/menu')).statusCode).toBe(200)
  expect((await store.activity.read({ search: input.id })).events).toHaveLength(1)
  const clear = { kind: 'employee', employee: { ...employee, duties: [] } }
  expect((await admin.put(path, { ...input, id: randomUUID(), revision: 2, change: clear })).statusCode).toBe(200)
  expect((await linked.get('/api/menu')).statusCode).toBe(401)
  const restricted = await enter()
  expect((await restricted.session()).scope).toEqual({
    blocked: false, dispatch: false, productReceipt: false, materialReceipt: false, review: [],
  })
  for (const url of ['/api/materials/receipts', '/api/materials/bills', '/api/batches/1/dispatches']) {
    expect((await restricted.put(url, {})).statusCode, url).toBe(403)
  }
})

test('EMP-002,004 role changes narrow a linked account and archived employees cannot regain access', async () => {
  const { admin, enter, input, update, store } = await practice()
  expect((await admin.put(path, input)).statusCode).toBe(200)
  const executive = await enter()
  expect((await update('admin', 3)).statusCode).toBe(409)
  expect((await update('chef', 3)).statusCode).toBe(200)
  expect((await executive.get('/api/menu')).statusCode).toBe(401)
  const bakery = await enter()
  expect((await bakery.session()).scope).toEqual({
    blocked: false, dispatch: true, productReceipt: false, materialReceipt: true, review: [],
  })
  expect((await bakery.get('/api/closing/shortages')).statusCode).toBe(403)
  expect((await update('chef', 4, false)).statusCode).toBe(200)
  const change = { kind: 'employee', employee: { ...employee, duties: [], active: false } }
  const archive = { ...input, id: randomUUID(), revision: 2, directoryRevision: 5, change }
  expect((await admin.put(path, archive)).statusCode).toBe(200)
  expect((await update('chef', 5)).statusCode).toBe(409)
  expect((await store.directory.read()).revision).toBe(5)
  expect(await store.directory.account(username)).toBeUndefined()
  expect((await bakery.get('/api/menu')).statusCode).toBe(401)
})
