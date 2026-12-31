import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { checkRoute } from '../server/assistant/promptAccess'
import { openStore } from '../server/store'
import { kitchenOrder, operator } from './hold-cancellation-fixture'

const url = '/api/checkout/total'
const forbidden = { statusCode: 403 }

async function setup() {
  const store = await openStore()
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

async function rejectEdits(check: (extra: object) => Promise<void>) {
  const { basket } = kitchenOrder()
  for (const extra of [
    { rateBps: 1300 }, { saving: 1000 }, { tax: 0 }, { outlet: 'CAF' }, { actor: operator },
    { items: [{ ...basket.items[0], price: 1 }] }, { discountRef: [randomUUID(), randomUUID()] },
    { discountRef: randomUUID(), discounts: [randomUUID()] }, { claimId: randomUUID() }, { menuRevision: undefined },
  ]) await check(extra)
}

test('OB-03A-03 · require a live same-origin counter identity, reject foreign drafts and untrusted amounts', async () => {
  const { app, store, login } = await setup()
  const { basket } = kitchenOrder()
  const request = { method: 'POST', url, payload: basket } as const
  expect((await app.inject(request)).statusCode).toBe(401)
  expect(await app.inject({ ...request, headers: await login('chef') })).toMatchObject(forbidden)
  await expect(store.reviewCounterTotal(basket, 'chef')).rejects.toMatchObject(forbidden)
  const headers = await login('cashier')
  const post = (payload: object) => app.inject({ ...request, headers, payload })
  for (const extra of [{ origin: 'https://example.org' }, { 'sec-fetch-site': 'same-site' }]) {
    expect(await app.inject({ ...request, headers: { ...headers, ...extra } })).toMatchObject(forbidden)
  }
  await rejectEdits(async extra => { expect((await post({ ...basket, ...extra })).statusCode).toBe(400) })
  const result = await post(basket)
  expect(result.json()).toMatchObject({ version: 1, payable: 24000 })
  expect(result.headers['cache-control']).toBe('no-store')
  const command = randomUUID()
  await store.stock.reserve({ command, orderId: basket.operationId, service: basket.service, items: basket.items }, operator)
  expect((await post({ ...basket, cartCommand: command })).statusCode).toBe(409)
  await app.inject({ method: 'POST', url: '/staff/sign-out', headers })
  expect((await post(basket)).statusCode).toBe(401)
  const owner = await login(operator)
  expect((await app.inject({ ...request, headers: owner, payload: { ...basket, cartCommand: command } })).statusCode).toBe(200)
  expect((await store.today()).count).toBe(0)
}, 90000)

test('OB-03A-04 · keep ambiguous, priced and compound prompts out of the model and preserve the Owner tax route', () => {
  for (const text of ['Explain this bill and pay', 'Review total for ₹50', 'Apply a 13% discount', 'Show GST breakdown and print']) {
    for (const path of ['', '/order']) expect(checkRoute(path, text, 'cashier')).toEqual({ invalid: true })
  }
  expect(checkRoute('', 'Show the GST breakdown.', 'cashier')).toEqual({ destination: 'order' })
  expect(checkRoute('', 'Explain the tax on this order', 'admin')).toEqual({ destination: 'books' })
  expect(() => checkRoute('', 'Show GST rules', 'cashier')).toThrow('account')
})
