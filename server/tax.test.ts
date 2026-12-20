import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp } from '../tests/fixture-app'
import { counterFixture } from '../tests/menu-fixture'
import { buildApp } from './app'
import type { StaffOptions } from './staff'

const path = '/api/company/tax'
const empty = { company: null, brand: null, sites: [], registrations: [], checks: [], rules: [], revision: 0 }

function counter() {
  return {
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: async () => ({ day: '2026-12-20', count: 0, total: 0, sales: [] }),
  }
}

function replacement() {
  return { read: vi.fn(async () => structuredClone(empty)), saveRule: vi.fn(), saveCheck: vi.fn() }
}

test('GST-006 the optional service can be replaced without installing company storage or Books', async () => {
  const tax = replacement()
  const app = buildSignedInApp({ ...counter(), tax })
  const legacy = buildSignedInApp(counter())
  onTestFinished(async () => { await legacy.close(); await app.close() })
  expect((await legacy.inject(path)).statusCode).toBe(404)
  expect((await app.inject('/api/company/books')).statusCode).toBe(404)
  const read = await app.inject(path)
  expect(read.json()).toEqual(empty)
  expect(read.headers['cache-control']).toBe('no-store')
  expect(tax.read).toHaveBeenCalledOnce()
  expect(tax.saveRule).not.toHaveBeenCalled()
  expect(tax.saveCheck).not.toHaveBeenCalled()
})

function staff(password: string): StaffOptions {
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  return { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier },
    { username: 'chef', role: 'executive-chef', verifier },
    { username: 'barista', role: 'cashier', verifier },
  ] }
}

test.each(['chef', 'barista'])('GST-006 blocks anonymous and %s access before consulting the tax service', async username => {
  const tax = replacement()
  const password = randomUUID()
  const app = buildApp({ ...counter(), tax }, undefined, undefined, staff(password))
  onTestFinished(() => app.close())
  const auth = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  const headers = { cookie: String(auth.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': auth.json().context }
  for (const request of [
    { method: 'GET', url: path }, { method: 'HEAD', url: path },
    { method: 'PUT', url: path + '/rules', payload: {} }, { method: 'PUT', url: path + '/checks', payload: {} },
  ] as const) {
    expect((await app.inject(request)).statusCode).toBe(401)
    expect((await app.inject({ ...request, headers })).statusCode).toBe(403)
  }
  for (const method of Object.values(tax)) expect(method).not.toHaveBeenCalled()
})

test('GST-006 bounds the larger document request before persistence', async () => {
  const tax = replacement()
  const app = buildSignedInApp({ ...counter(), tax })
  onTestFinished(() => app.close())
  const request = { url: path + '/checks', method: 'PUT' as const, payload: { item: 'a'.repeat(129 * 1024) } }
  expect((await app.inject(request)).statusCode).toBe(413)
  expect(tax.saveCheck).not.toHaveBeenCalled()
})
