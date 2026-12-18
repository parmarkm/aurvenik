import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { CalendarInput } from '../shared/planning/calendar'
import { hasStaffPermission, staffRoles, type StaffRole } from '../shared/staff'
import { buildApp } from './app'
import { mutationPermission } from './staff-policy'
import { openStore } from './store'

const url = '/api/materials/calendar'
const period = { type: 'festival' as const, id: randomUUID(), name: 'Diwali', start: '2026-11-08', end: '2026-11-09' }
const initial: CalendarInput = { operationId: randomUUID(), revision: 0, periods: [period] }

test('identical commands replay after removal, no-op edits keep the revision and audit writes are atomic', async () => {
  const db = await openStore()
  onTestFinished(() => db.close())
  const { save, read } = db.planningCalendar
  expect(await read()).toEqual({ periods: [], revision: 0 })
  const results = await Promise.all([save(initial, 'owner'), save(initial, 'owner')])
  expect(results[0]).toEqual({ periods: [period], revision: 1 })
  expect(results[1]).toEqual(results[0])
  await expect(save(initial, 'other')).rejects.toMatchObject({ statusCode: 409 })
  await expect(save({ ...initial, periods: [] }, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  const noop = await save({ ...results[0], operationId: randomUUID() }, 'owner')
  expect(noop).toEqual(results[0])
  const empty = await save({ operationId: randomUUID(), periods: [], revision: 1 }, 'owner')
  expect(empty).toEqual({ periods: [], revision: 2 })
  expect(await save(initial, 'owner')).toEqual(results[0])
  expect(await read()).toEqual(empty)
  expect((await db.activity.read({ search: 'Planning calendar' })).events).toHaveLength(2)
  expect((await db.activity.read({ search: initial.operationId })).events).toMatchObject([
    { action: 'Planning calendar updated', actor: 'owner', details: 'Revision 1 · 1 period' },
  ])
}, 40_000)

test('two editors cannot overwrite each other with the same revision', async () => {
  const db = await openStore()
  onTestFinished(() => db.close())
  const other = { ...initial, operationId: randomUUID(), periods: [{ ...period, name: 'Eid' }] }
  const results = await Promise.allSettled([db.planningCalendar.save(initial, 'owner'), db.planningCalendar.save(other, 'chef')])
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(r => r.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } })
  expect((await db.planningCalendar.read()).revision).toBe(1)
  expect((await db.activity.read({ search: 'Planning calendar' })).events).toHaveLength(1)
}, 40_000)

test('only managers edit, and calendar reads exclude outlet roles', () => {
  const allowed = (method: string) => {
    const permission = mutationPermission(method, url)
    return staffRoles.filter(role => permission === 'read' || hasStaffPermission(role, permission))
  }
  expect(allowed('PUT')).toEqual(['admin', 'executive-chef'])
  expect(allowed('GET')).toEqual(['admin', 'executive-chef', 'chef'])
  expect(allowed('HEAD')).toEqual(allowed('GET'))
})

async function session(app: ReturnType<typeof buildApp>, username: string, password: string) {
  const login = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  expect(login.statusCode).toBe(200)
  const headers = { cookie: String(login.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': login.json().context }
  return {
    read: () => app.inject({ url, headers }),
    put: (payload: object) => app.inject({ method: 'PUT', url, payload, headers }),
  }
}

test('owner and executive chef can edit, bakery can view and invalid overlaps leave the calendar intact', async () => {
  const store = await openStore()
  const password = randomUUID()
  const salt = Buffer.alloc(16, 5)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const roles: StaffRole[] = ['admin', 'executive-chef', 'chef']
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: roles.map(role => ({ role, verifier, username: role })) })
  onTestFinished(async () => { await app.close(); await store.close() })
  expect((await app.inject({ url })).statusCode).toBe(401)
  const owner = await session(app, 'admin', password)
  const executive = await session(app, 'executive-chef', password)
  const baker = await session(app, 'chef', password)
  expect((await baker.put(initial)).statusCode).toBe(403)
  expect((await owner.put(initial)).json()).toEqual({ revision: 1, periods: [period] })
  const change = { ...initial, revision: 1, operationId: randomUUID() }
  expect((await executive.put({ ...change, periods: [period, { ...period, id: randomUUID() }] })).statusCode).toBe(400)
  expect((await baker.read()).json()).toEqual({ revision: 1, periods: [period] })
  expect((await executive.put({ ...change, periods: [] })).json()).toEqual({ revision: 2, periods: [] })
  expect((await store.activity.read({ search: change.operationId })).events).toMatchObject([{ actor: 'executive-chef' }])
}, 40_000)
