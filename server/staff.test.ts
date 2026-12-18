import { scryptSync } from 'node:crypto'
import { afterEach, expect, test } from 'vitest'
import Fastify from 'fastify'
import { registerStaff } from './staff'
import { staffRoles, type StaffRole } from '../shared/staff'

const password = 'test-only-staff-password'
const salt = Buffer.alloc(16)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const app = Fastify()
registerStaff(app, { secure: true, accounts: staffRoles.map(role => ({ role, username: role, verifier })) })
for (const path of ['/api/batches/1/output', '/api/batches/1/dispatches', '/api/batches/1/receipts', '/api/settings/ai', '/api/stock/reservation', '/api/batches/1/waste/outlet', '/api/batches/1/waste/report-id/decision']) {
  app.put(path, async () => ({ ok: true }))
}
app.post('/api/checkout', async () => ({ ok: true }))
afterEach(async () => { await app.close() })

async function login(role: StaffRole) {
  const response = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: role, password } })
  expect(response.statusCode).toBe(200)
  expect(response.headers['set-cookie']).toContain('HttpOnly; SameSite=Strict')
  expect(response.headers['set-cookie']).toContain('Secure')
  return String(response.headers['set-cookie']).split(';')[0]
}

async function permissions(role: StaffRole, expected: number[]) {
  const cookie = await login(role)
  const requests = [
    ['PUT', '/api/batches/1/output'], ['PUT', '/api/batches/1/dispatches'], ['PUT', '/api/batches/1/receipts'],
    ['POST', '/api/checkout'], ['PUT', '/api/settings/ai'], ['PUT', '/api/stock/reservation'],
    ['PUT', '/api/batches/1/waste/outlet'], ['PUT', '/api/batches/1/waste/report-id/decision'],
  ] as const
  const results = await Promise.all(requests.map(([method, url]) => app.inject({ method, url, headers: { cookie } })))
  expect(results.map(result => result.statusCode)).toEqual(expected)
  await app.inject({ method: 'POST', url: '/staff/sign-out', headers: { cookie } })
  expect((await app.inject({ method: 'POST', url: '/api/checkout', headers: { cookie } })).statusCode).toBe(401)
}

test('staff sessions enforce permissions and logout revokes them', async () => {
  expect((await app.inject({ method: 'POST', url: '/api/checkout' })).statusCode).toBe(401)
  const invalid = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'chef', password: 'wrong-passphrase' } })
  expect(invalid.statusCode).toBe(401)
  expect(invalid.headers['set-cookie']).toBeUndefined()
  await permissions('chef', [200, 200, 403, 403, 403, 403, 403, 403])
  await permissions('cashier', [403, 403, 200, 200, 403, 200, 200, 403])
  await permissions('executive-chef', [200, 200, 403, 403, 403, 403, 403, 200])
  await permissions('cafe', [403, 403, 200, 200, 403, 200, 200, 403])
  await permissions('admin', [200, 200, 200, 200, 200, 200, 200, 200])
  await permissions('dispatch-helper', [403, 200, 403, 403, 403, 403, 403, 403])
  await permissions('receiving-helper', [403, 403, 200, 403, 403, 403, 200, 403])
})
