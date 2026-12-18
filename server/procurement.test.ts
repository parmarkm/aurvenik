import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { StaffRole } from '../shared/staff'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/materials/procurement'

async function fixture() {
  const password = randomUUID()
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const roles: StaffRole[] = ['executive-chef', 'chef', 'cashier']
  const accounts = roles.map(role => ({ role, username: role, verifier }))
  const store = await openStore()
  const app = buildApp(store, undefined, undefined, { secure: false, accounts })
  onTestFinished(async () => { await app.close(); await store.close() })
  async function login(username: string) {
    const res = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    return { cookie: String(res.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': String(res.json().context) }
  }
  return { app, store, login }
}

test('server enforces staff roles for supplier details, financial commitments and requisitions', async () => {
  const { app, store, login } = await fixture()
  const headers = await login('chef')
  const manager = await login('executive-chef')
  const cashier = await login('cashier')
  const supplier = { action: 'supplier', operationId: randomUUID(), supplier: 'City Mill', active: true }
  const indent = { action: 'indent', operationId: randomUUID(), lines: [{ code: 'ING-0001', quantity: 400 }] }
  const write = (payload: object, user = headers) => app.inject({ url, method: 'PUT', headers: user, payload })
  expect((await app.inject({ url })).statusCode).toBe(401)
  expect((await app.inject({ url, headers: cashier })).statusCode).toBe(403)
  expect((await write(indent, cashier)).statusCode).toBe(403)
  expect((await write(supplier)).statusCode).toBe(403)
  expect((await write(supplier, manager)).statusCode).toBe(200)
  expect((await write({ ...indent, actor: 'owner' })).statusCode).toBe(400)
  expect((await write(indent)).json()).toMatchObject({ actor: 'chef', action: 'indent' })
  expect((await write({ action: 'order', supplier: 'City Mill', operationId: randomUUID(),
    lines: [{ ...indent.lines[0], amount: 1000, tax: 0 }] })).statusCode).toBe(403)
  expect((await write({ action: 'close', operationId: randomUUID(), targetId: indent.operationId, reason: 'Duplicate' })).statusCode).toBe(403)
  expect((await store.materialBook()).procurement).toHaveLength(2)
  expect((await store.activity.read({ search: 'IND-2' })).events[0]).toMatchObject({ actor: 'chef', action: 'Indent raised' })
})
