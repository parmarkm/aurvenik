import { randomUUID, scryptSync } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, onTestFinished, test } from 'vitest'
import { batchLocations } from '../shared/batches'
import { buildApp } from './app'
import { openBakeryFixture } from '../tests/bakery-store'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>

async function dispatch({ batches }: Store) {
  const { number } = await batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: '2026-12-14', days: 1,
  })
  await batches.complete(number, 10)
  return batches.dispatch(number, { operationId: randomUUID(), quantity: 7 })
}

function accounts(store: Store) {
  const password = randomUUID()
  const salt = Buffer.alloc(16, 7)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier },
    { username: 'barista', role: 'cashier', verifier },
    { username: 'baker', role: 'chef', verifier },
  ] })
  async function login(username: string) {
    const reply = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(reply.statusCode).toBe(200)
    return String(reply.headers['set-cookie']).split(';')[0]
  }
  const path = '/api/batches/1/waste/'
  const put = (cookie: string, action: string, payload: object) =>
    app.inject({ method: 'PUT', url: path + action, payload, headers: { cookie } })
  return { app, login, put }
}

async function fixture() {
  let now = new Date('2026-12-14T12:00:00+05:30')
  const store = await openBakeryFixture(undefined, () => now)
  const api = accounts(store)
  onTestFinished(async () => { await api.app.close(); await store.close() })
  const plan = await dispatch(store)
  now = new Date('2026-12-16T00:00:00+05:30')
  const photo = (await readFile('public/branding/nuark.png')).toString('base64')
  const input = { operationId: randomUUID(), quantity: 4, photo, expiredTransfer: true, reason: 'Expired in transit' }
  return { ...api, store, input, dispatchId: plan.dispatches![0].operationId }
}

test('expired transfers require valid photo evidence and server-assigned dispatch links', async () => {
  const { store, login, put, input } = await fixture()
  const cashier = await login('barista')
  for (const changes of [
    { photo: '' }, { photo: 'dGV4dA==' }, { photo: undefined }, { reason: ' ' }, { quantity: 0 },
    { quantity: 1.5 }, { reportedBy: 'owner' }, { dispatchLinks: [] }, { expiredTransfer: 'true' },
  ]) {
    expect((await put(cashier, 'outlet', { ...input, ...changes })).statusCode).toBe(400)
  }
  expect((await put(cashier, 'outlet', { ...input, quantity: 8 })).statusCode).toBe(409)
  expect(await store.waste.photo(input.operationId)).toBeUndefined()
  const [plan] = (await store.batches.read()).plans
  expect(plan.waste).toBeUndefined()
  expect(batchLocations(plan)).toEqual({ transit: 7, bakery: 3, received: 0 })
}, 30_000)

test('only the destination team confirms a transfer and only an admin can approve disposal', async () => {
  const { app, login, put, input, dispatchId } = await fixture()
  const cashier = await login('barista')
  const baker = await login('baker')
  const owner = await login('owner')
  expect((await put('', 'outlet', input)).statusCode).toBe(401)
  expect((await put(baker, 'outlet', input)).statusCode).toBe(403)
  expect((await put(cashier, 'bakery', input)).statusCode).toBe(403)
  const confirmed = await put(cashier, 'outlet', input)
  expect(confirmed.json()).toMatchObject({
    reportedBy: 'barista', status: 'pending', location: 'outlet', dispatchLinks: [{ dispatchId, quantity: 4 }],
  })
  const returned = await put(baker, 'bakery', { ...input, operationId: randomUUID(), quantity: 3 })
  expect(returned.json()).toMatchObject({ reportedBy: 'baker', location: 'bakery' })
  const approval = (user: string) => put(user, input.operationId + '/decision', { decision: 'approved' })
  expect((await approval(cashier)).statusCode).toBe(403)
  expect((await approval(baker)).statusCode).toBe(403)
  const evidence = await app.inject({ url: '/api/waste/photos/' + input.operationId, headers: { cookie: owner } })
  expect(evidence.rawPayload).toEqual(Buffer.from(input.photo, 'base64'))
  expect((await approval(owner)).json()).toMatchObject({ decidedBy: 'owner', status: 'approved' })
}, 30_000)
