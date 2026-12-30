import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOperation, localOnly, permits } from '../shared/operations'
import type { SaleDecision } from '../shared/recipes/approval'

const view = { method: 'POST', url: '/api/recipes/sale-review', payload: {
  version: 1, productId: 'coffee', recipeRevision: 1, menuRevision: 0,
} } as const
const change = { method: 'PUT', url: '/api/recipes/sale-approval' } as const

async function practice() {
  const store = await openStore(undefined, undefined, true)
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
  return { app, login }
}

test('OB-02C-P03 production reads, Owner confirmation, no cross-origin or revoked approval', async () => {
  const { app, login } = await practice()
  expect((await app.inject(view)).statusCode).toBe(401)
  const headers = await login('owner')
  const response = await app.inject({ ...view, headers })
  expect(response.statusCode).toBe(200)
  expect(response.headers['cache-control']).toBe('no-store')
  const payload: SaleDecision = { ...view.payload, decisionRevision: 0, installationId: response.json().installationId,
    operationId: randomUUID(), target: 'approved', confirmed: true, packaging: 'none' }
  await checkPermissions(app, login, payload)
  for (const request of [view, { ...change, payload }]) {
    for (const origin of ['', 'https://other.example']) {
      expect((await app.inject({ ...request, headers: { ...headers, origin } })).statusCode).toBe(403)
    }
    expect((await app.inject({ ...request, headers: { ...headers, 'sec-fetch-site': 'same-site' } })).statusCode).toBe(403)
  }
  const send = (body: unknown) => app.inject({ ...change, headers, payload: body as object })
  for (const extra of [{ actor: 'chef' }, { target: 'revoked', reason: '' }, { confirmed: false }, { packaging: undefined }]) {
    expect((await send({ ...payload, ...extra })).statusCode).toBe(400)
  }
  expect((await send(payload)).json()).toMatchObject({ actor: 'test-owner', decisionRevision: 1 })
  expect((await app.inject({ method: 'POST', url: '/staff/sign-out', headers })).statusCode).toBe(200)
  expect((await send(payload)).statusCode).toBe(401)
  expect((await app.inject({ ...view, headers })).statusCode).toBe(401)
}, 90000)

test('OB-02C-P03 local requests have matching permissions and no model fallback', () => {
  const intents = ['Show the sale review for Cappuccino.', 'Prepare Cappuccino for sale approval.',
    'Review withdrawing Cappuccino from sale.']
  for (const [index, text] of intents.entries()) {
    const operation = localOperation(text)!
    expect(permits('admin', operation)).toBe(true)
    expect(permits('chef', operation)).toBe(index === 0)
    expect(permits('cashier', operation)).toBe(false)
    expect(checkRoute('', text, 'admin')).toEqual({ destination: 'recipe' })
    expect(checkRoute('/recipe', text, 'admin')).toEqual({ invalid: true })
  }
  expect(localOnly('Show the sale review')).toBe(true)
  expect(checkRoute('/recipe', 'Show the sale review', 'admin')).toEqual({ invalid: true })
})

type Practice = Awaited<ReturnType<typeof practice>>
async function checkPermissions(app: Practice['app'], login: Practice['login'], payload: SaleDecision) {
  for (const role of ['chef', 'cashier']) {
    const staff = await login(role)
    expect((await app.inject({ ...view, headers: staff })).statusCode).toBe(role === 'chef' ? 200 : 403)
    expect((await app.inject({ ...change, payload, headers: staff })).statusCode).toBe(403)
  }
}
