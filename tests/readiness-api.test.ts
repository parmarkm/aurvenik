import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { stockCoffee } from './cleared-sale'

async function practice() {
  const store = await openStore(undefined, () => new Date('2026-12-30T09:00:00Z'))
  const password = randomUUID()
  await store.directory.setup({ username: 'test-owner', operationId: randomUUID(), password })
  for (const [i, role] of (['chef', 'cashier'] as const).entries()) {
    await store.directory.save({
      username: 'test-' + role, operationId: randomUUID(), password, role, revision: i + 1, active: true,
    }, 'test-owner')
  }
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  async function login(role: string) {
    const response = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'test-' + role, password } })
    expect(response.statusCode).toBe(200)
    return { cookie: String(response.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': response.json().context as string }
  }
  return { app, login, store }
}

const review = '/api/checkout/readiness'
const charge = '/api/checkout'
const validate = charge + '/validate'
const service = 'Takeaway' as const

test('OB-02C-01 unlinked ₹99 drink alone or with a reserved purchased unit never issues a partial sale', async () => {
  const { store, app, login } = await practice()
  const headers = await login('cashier')
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload, headers })
  const item = { name: 'Fresh drink', price: 9900, category: 'Drinks', active: true, barcode: '000123456788' }
  const first = await store.menu.save({ revision: 0, operationId: randomUUID(), product: { ...item, stockMode: 'made-to-order' } })
  const drink = { productId: first.products.find(p => p.barcode === item.barcode)!.id, quantity: 1 }
  const juice = { ...item, name: 'Sealed juice', price: 4500, barcode: '000123456789', stockMode: 'purchased' as const }
  const menu = await store.menu.save({ revision: 1, operationId: randomUUID(), product: juice })
  const productId = menu.products.find(p => p.barcode === juice.barcode)!.id
  const lot = await store.purchases.receive({ productId, menuRevision: 2, quantity: 2, lot: 'S-004',
    operationId: randomUUID(), manufactured: '2026-12-29', expiry: '2026-12-31' }, 'test-owner')
  const alone = { operationId: randomUUID(), service, items: [drink], menuRevision: 2 }
  const mixed = { ...alone, operationId: randomUUID(), items: [drink, { productId, quantity: 1 }] }
  const previous = randomUUID()
  await store.stock.reserve({ command: previous, orderId: mixed.operationId, items: mixed.items, scan: lot.number }, 'test-cashier')
  const snapshot = () => Promise.all([store.stock.read(), store.inventory.read(), store.today(), store.holds.list()])
  const before = await snapshot()
  for (const input of [alone, mixed]) {
    expect((await post(review, input)).json()).toMatchObject({ status: 'blocked',
      issues: [{ productId: drink.productId, reason: 'NO_RECIPE' }] })
    for (const url of [validate, charge]) expect((await post(url, input)).statusCode).toBe(422)
  }
  expect(await snapshot()).toEqual(before)
  const corrected = { ...mixed, items: mixed.items.slice(1) }
  await store.stock.reserve({ command: randomUUID(), previous, orderId: mixed.operationId, items: corrected.items }, 'test-cashier')
  expect((await post(charge, corrected)).json()).toMatchObject({ number: 1, total: 4500 })
  expect((await store.stock.read())[productId].outlet).toBe(1)
}, 90000)

test('OB-02C-08 cashier can review a basket but cannot forge clearance or act after sign-out', async () => {
  const { store, app, login } = await practice()
  await stockCoffee(store)
  const payload = { operationId: randomUUID(), service, items: [{ productId: 'coffee', quantity: 1 }] }
  const request = { method: 'POST', url: review, payload } as const
  expect((await app.inject(request)).statusCode).toBe(401)
  expect((await app.inject({ ...request, headers: await login('chef') })).statusCode).toBe(403)
  const headers = await login('cashier')
  expect((await app.inject({ ...request, headers: { ...headers, origin: 'https://example.org' } })).statusCode).toBe(403)
  const result = (await app.inject({ ...request, headers })).json()
  expect(result).toEqual({ version: 1, status: 'ready', issues: [], reviewRef: expect.stringMatching(/^[a-f0-9]{64}$/) })
  for (const url of [review, charge, validate]) {
    expect((await app.inject({ ...request, headers, url, payload: { ...payload, ready: true } })).statusCode).toBe(400)
  }
  for (const order of [payload, { ...payload, reviewRef: '0'.repeat(64) }]) {
    expect((await app.inject({ ...request, headers, url: charge, payload: order })).statusCode).toBe(422)
  }
  await app.inject({ method: 'POST', url: '/staff/sign-out', headers })
  expect((await app.inject({ ...request, headers })).statusCode).toBe(401)
  expect((await store.today()).count).toBe(0)
}, 90000)
