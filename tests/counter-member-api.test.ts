import { reviewed, stockCoffee } from './cleared-sale'
import { withSessionCheck } from '../server/operator'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { checkRoute } from '../server/assistant/promptAccess'
import { practiceMembers } from '../server/practiceMembers'
import { memberRequest } from '../shared/membership'
import { memberCounter, owner, search, session } from './member-fixture'
import { kitchenOrder, operator } from './hold-cancellation-fixture'
import { prepareSites } from './sites-fixture'

const url = '/api/checkout/member'
const request = { method: 'POST', url, payload: search() } as const

async function setup() {
  const store = await memberCounter(practiceMembers)
  const password = randomUUID()
  await store.directory.setup({ username: operator, password, operationId: randomUUID() })
  for (const [i, role] of (['chef', 'cashier'] as const).entries()) {
    await store.directory.save({ operationId: randomUUID(), revision: i + 1, username: role,
      active: true, password, role }, operator)
  }
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const login = async (username: string) => {
    const result = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(result.statusCode).toBe(200)
    return { cookie: String(result.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': result.json().context as string }
  }
  return { store, app, login }
}

async function map(store: Awaited<ReturnType<typeof memberCounter>>) {
  const { company, cafe, bakery } = await prepareSites(store)
  await store.workforce.save({
    id: randomUUID(), directoryRevision: 3, companyId: company.id, revision: 0,
    change: { kind: 'mapping', mapping: { bakeryId: bakery.id, outletId: cafe.id } },
  }, operator)
}

test('OB-03B-02 · reject absent consent, claims, ambiguous evidence and attempts to grant authority', () => {
  const input = search()
  for (const extra of [
    { adult: false }, { consent: undefined }, { consent: false }, { notice: 'old' }, { status: 'active' },
    { actor: operator }, { wallet: 'primary' }, { rate: 10 }, { outletId: 'CAF' }, { matched: true },
    { basket: { ...input.basket, claimId: randomUUID() } }, { basket: { ...input.basket, menuRevision: undefined } },
    { action: 'verify', reviewRef: randomUUID() }, { action: 'verify', matched: true },
    { lookup: { ...input.lookup, mobile: '+12025550103' } }, { lookup: [input.lookup] },
  ]) expect(memberRequest.safeParse({ ...input, ...extra }).success).toBe(false)
  for (const value of ['NUARK-A7', 'NUARK-A7K92P NUARK-P4M8CX', 'NUARK-A7K92P\nPAY', 'upi://pay?id=NUARK-A7K92P',
    'https://example.com/NUARK-A7K92P', 'verify membership', '9876', '9876543210 8888888888']) {
    for (const method of ['id', 'qr', 'barcode', 'mobile']) {
      expect(memberRequest.safeParse({ ...input, lookup: { method, value } }).success).toBe(false)
    }
  }
})

test('OB-03B-03 · counter role, company, assignment, same origin and live operator session required', async () => {
  const { store, app, login } = await setup()
  expect((await app.inject(request)).statusCode).toBe(401)
  expect((await app.inject({ ...request, headers: await login('chef') })).statusCode).toBe(403)
  const headers = await login('cashier')
  for (const extra of [{ origin: 'https://example.com' }, { 'sec-fetch-site': 'same-site' }]) {
    expect((await app.inject({ ...request, headers: { ...headers, ...extra } })).statusCode).toBe(403)
  }
  expect((await app.inject({ ...request, headers: { cookie: headers.cookie } })).statusCode).toBe(403)
  expect((await app.inject({ ...request, headers })).statusCode).toBe(409)
  await map(store)
  await expect(store.reviewCounterMember(request.payload, { username: 'chef', role: 'admin' }, session))
    .rejects.toMatchObject({ statusCode: 403 })
  const result = await app.inject({ ...request, headers })
  expect(result.headers['cache-control']).toBe('no-store')
  expect(result.json()).toMatchObject({ status: 'match', wallet: 'family' })
  expect(result.body).not.toMatch(/A7K92P|P4M8CX|0103|0104|fixture-owner/)
  const payload = { ...search(request.payload.basket), action: 'verify', matched: true, reviewRef: result.json().reviewRef }
  const other = await login('cashier')
  expect((await app.inject({ ...request, payload, headers: other })).json()).toMatchObject({ reason: 'changed' })
  expect((await app.inject({ ...request, payload, headers })).json()).toMatchObject({ status: 'verified' })
  await app.inject({ method: 'POST', url: '/staff/sign-out', headers })
  expect((await app.inject({ ...request, payload, headers })).statusCode).toBe(401)
}, 90000)

test('OB-03B-03 · strict body and current editable cart are checked before disclosing or logging a match', async () => {
  const { store, app, login } = await setup()
  await map(store)
  const headers = await login('cashier')
  const post = (extra: object) => app.inject({ ...request, headers, payload: { ...request.payload, ...extra } })
  const { basket } = request.payload
  for (const extra of [{ wallet: 'family' }, { consent: false }, { matched: true }, { basket: { ...basket, claimId: randomUUID() } }]) {
    expect((await post(extra)).statusCode).toBe(400)
  }
  expect((await app.inject({ ...request, headers, url: url + '?extra=1' })).statusCode).toBe(400)
  const command = randomUUID()
  await store.stock.reserve({ command, orderId: basket.operationId, service: basket.service, items: basket.items }, operator)
  expect((await post({ basket: { ...basket, cartCommand: command } })).statusCode).toBe(409)
  expect((await store.activity.read({ search: 'Member access' })).events).toHaveLength(0)
  const valid = search({ ...basket, cartCommand: command })
  expect(await store.reviewCounterMember(valid, owner, session)).toMatchObject({ status: 'match' })
  expect((await store.today()).count).toBe(0)
}, 90000)

test('OB-03B-03 · local prompt opens an empty form, keeping pasted identifiers and mixed intents out of models', () => {
  for (const text of ['Verify membership and charge', 'Find member NUARK-A7K92P', 'NUARKABCDEFG', 'n u ark- A7 K9 2P',
    'Add a loaf and check NUARK-A7K92P', 'Find a member +1 (202) 555-0103', 'Show member discount', 'NUARK-ＦＧＨＪＫＬ']) {
    for (const path of ['', '/order', '/recipe']) expect(checkRoute(path, text, 'cashier')).toEqual({ invalid: true })
  }
  // Existing branding preset remains available to the settings model.
  expect(checkRoute('', 'Use the NuArk preset', 'admin')).toEqual({})
  expect(checkRoute('', 'Find a member for this order.', 'cashier')).toEqual({ destination: 'order' })
  expect(checkRoute('/order', 'Verify membership for this order.', 'cashier')).toEqual({ invalid: true })
})

test('OB-03B-03/04 · payment lease and session loss roll back access, no response reaches a revoked cashier', async () => {
  const { store, login, app } = await setup()
  await map(store)
  await stockCoffee(store, 2)
  const { hold, basket, orderId } = kitchenOrder()
  await store.holds.hold(hold, operator)
  const { reviewRef } = await reviewed(store, basket, operator)
  await store.holds.claim({ operationId: orderId, claimId: randomUUID(), reviewRef }, operator)
  await expect(store.reviewCounterMember(search({ ...basket, holdRevision: 0 }), owner, session))
    .rejects.toMatchObject({ statusCode: 409 })
  const headers = await login('cashier')
  // Simulate revocation just after the basket and menu have been checked.
  let checks = 0
  let pending!: Promise<unknown>
  withSessionCheck(() => ++checks < 3, () => {
    pending = store.reviewCounterMember(search(), owner, session)
  })
  await expect(pending).rejects.toMatchObject({ statusCode: 403 })
  await store.directory.save({ operationId: randomUUID(), revision: 3, username: 'cashier', role: 'cashier', active: false }, operator)
  const denied = await app.inject({ ...request, headers })
  expect(denied.statusCode).toBe(403)
  expect(denied.body).not.toMatch(/92P|0103|wallet/)
  const { events } = await store.activity.read({ search: '' })
  expect(events.filter(row => row.action === 'Member access')).toHaveLength(0)
  expect(events[0]).toMatchObject({ action: 'Access denied', actor: 'cashier' })
}, 90000)
