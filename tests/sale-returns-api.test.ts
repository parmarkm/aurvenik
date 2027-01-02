import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import type { StaffIdentity } from '../shared/staff'
import { billingOwner as owner } from './billingFixture'
import { cashier } from './posSetup'
import { approvalForSale, reviewedReturn, splitSale, type ReturnTeam } from './saleReturnFixture'

const url = '/api/sale-returns'
const detail = url + '/1'
const review = { method: 'POST', url: url + '/review' } as const
const confirm = { method: 'PUT', url } as const
const chef = { role: 'executive-chef', username: 'kitchen' } as const
const approve = approvalForSale(1)

async function update({ store }: ReturnTeam, user: StaffIdentity, active = true) {
  const { revision } = await store.directory.read()
  const password = randomUUID()
  await store.directory.save({
    revision, ...user, active, operationId: randomUUID(), ...(active && { password }),
  }, owner.username)
  return { username: user.username, password }
}

async function managed() {
  const team = await splitSale()
  const app = buildApp(team.store)
  onTestFinished(() => app.close())
  async function login(user: StaffIdentity) {
    const payload = await update(team, user)
    const result = await app.inject({ method: 'POST', url: '/staff/sign-in', payload })
    expect(result.statusCode).toBe(200)
    return { cookie: String(result.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': String(result.json().context) }
  }
  return { team, app, login, desk: team.store.saleReturns }
}

test('OB-03G G3 · require a signed-in operator at this counter, strict receipt and explicit confirmation', async () => {
  const { app, login, desk } = await managed()
  const headers = await login(owner)
  const payload = await reviewedReturn(desk, approve)
  for (const request of [{ url }, { url: detail }, { ...review, payload: approve }, { ...confirm, payload }]) {
    expect((await app.inject(request)).statusCode).toBe(401)
    for (const extra of [{ origin: 'https://example.invalid' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' }]) {
      expect((await app.inject({ ...request, headers: { ...headers, ...extra } })).statusCode).toBe(403)
    }
  }
  for (const id of ['0', '1e2', '-1', '1.5', '2147483648', '1?actor=sam']) {
    expect((await app.inject({ url: url + '/' + id, headers })).statusCode).toBe(400)
  }
  const send = (value: object) => app.inject({ ...confirm, headers, payload: value })
  for (const extra of [{ actor: 'owner' }, { confirmed: false }, { proof: '' }, { id: '1' }, { request: { ...approve, amount: 1 } }]) {
    expect((await send({ ...payload, ...extra })).statusCode).toBe(400)
  }
  expect((await send({ ...payload, request: { ...approve, reason: 'wrong-order' } })).statusCode).toBe(409)
  expect((await app.inject({ method: 'POST', url: '/staff/sign-out', headers })).statusCode).toBe(200)
  expect((await send(payload)).statusCode).toBe(401)
  expect((await desk.lookup(1, owner)).approval).toBeUndefined()
}, 60_000)

test('OB-03G G3 · protect approval, payout and retry across staff, scope and session changes', async () => {
  const { app, login, desk, team } = await managed()
  const admin = await login(owner)
  const barista = await login(cashier)
  const stale = await reviewedReturn(desk, approve)
  const kitchen = await login(chef)
  expect((await app.inject({ url, headers: kitchen })).statusCode).toBe(403)
  expect((await app.inject({ ...review, headers: barista, payload: approve })).statusCode).toBe(403)
  expect((await app.inject({ ...confirm, headers: admin, payload: stale })).statusCode).toBe(409)
  const { proof } = (await app.inject({ ...review, headers: admin, payload: approve })).json()
  const command = { ...stale, proof }
  expect((await app.inject({ ...confirm, headers: barista, payload: command })).statusCode).toBe(403)
  expect((await app.inject({ ...confirm, headers: admin, payload: command })).statusCode).toBe(200)
  const queue = await app.inject({ url, headers: barista })
  expect(queue.headers['cache-control']).toBe('no-store')
  expect(queue.json()).toMatchObject([{ receipt: 1, total: 18000 }])
  expect(queue.body).not.toMatch(/reason|disposition|customer|buyer|proof|actor|reference|orderId/i)
  await verifyPayout(app, admin, barista)
  await update(team, cashier, false)
  await expect(desk.lookup(1, cashier)).rejects.toMatchObject({ statusCode: 403 })
  expect(await desk.pending(owner)).toEqual([])
}, 60_000)

type Headers = { cookie: string; 'x-aurvenik-session': string }
async function verifyPayout(app: ReturnType<typeof buildApp>, admin: Headers, barista: Headers) {
  const request = { action: 'record', receipt: 1, reference: 'TEST-CARD-UPI' }
  const result = await app.inject({ ...review, headers: barista, payload: request })
  expect(result.statusCode).toBe(200)
  const payload = { id: randomUUID(), proof: result.json().proof, request, confirmed: true }
  const send = (headers: Headers) => app.inject({ ...confirm, headers, payload })
  expect((await send(admin)).statusCode).toBe(409)
  const recorded = await send(barista)
  expect(recorded.json()).toMatchObject({ payout: { reference: request.reference } })
  expect((await send(barista)).json()).toEqual(recorded.json())
  expect((await send(admin)).statusCode).toBe(403)
  expect((await app.inject({ url: detail, headers: barista })).json()).toEqual(recorded.json())
}
