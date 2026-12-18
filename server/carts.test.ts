import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { RecoverableCart } from '../shared/carts'
import { openStore } from './store'
import { buildApp } from './app'

const password = randomUUID()
const salt = Buffer.alloc(16, 7)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const accounts = [
  { username: 'owner', role: 'admin', verifier },
  { username: 'sam', role: 'cashier', verifier },
  { username: 'kitchen', role: 'chef', verifier },
] as const
const order = () => ({
  orderId: randomUUID(), command: randomUUID(), service: 'Dine in' as const,
  items: [{ productId: 'coffee', quantity: 1 }],
})
const target = (cart: Pick<RecoverableCart, 'orderId' | 'command'>) => ({
  orderId: cart.orderId, previous: cart.command, command: randomUUID(),
})

async function setup(required = true) {
  const store = await openStore()
  const app = buildApp(store, undefined, undefined, required ? { secure: false, accounts: [...accounts] } : undefined)
  onTestFinished(async () => { await app.close(); await store.close() })
  async function login(username: string) {
    if (!required) return {}
    const signed = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    return { cookie: String(signed.headers['set-cookie']).split(';')[0] }
  }
  function counter(headers: { cookie?: string }) {
    return {
      list: () => app.inject({ url: '/api/carts', headers }),
      reserve: (payload: object) => app.inject({ method: 'PUT', url: '/api/stock/reservation', headers, payload }),
      recover: (payload: object) => app.inject({ method: 'POST', url: '/api/carts/recover', headers, payload }),
      release: (payload: object) => app.inject({ method: 'POST', url: '/api/carts/release', headers, payload }),
    }
  }
  return { app, sam: counter(await login('sam')), chef: counter(await login('kitchen')), admin: counter(await login('owner')) }
}

test('staff own their carts, admin can take over and other roles cannot read or claim them', async () => {
  const { app, sam, chef, admin } = await setup()
  expect((await app.inject('/api/carts')).statusCode).toBe(401)
  const first = order()
  expect((await sam.reserve({ ...first, owner: 'owner' })).statusCode).toBe(422)
  expect((await sam.reserve(first)).statusCode).toBe(200)
  expect((await sam.list()).json()).toMatchObject([{ owner: 'sam', items: first.items, allocation: [] }])
  expect((await chef.list()).statusCode).toBe(403)
  const action = target(first)
  expect((await chef.recover(action)).statusCode).toBe(403)
  expect((await sam.release({ ...action, reason: 'Cancel order' })).statusCode).toBe(403)
  expect((await admin.recover({ ...action, admin: true })).statusCode).toBe(400)
  const result = await admin.recover(action)
  expect(result.json()).toMatchObject({ owner: 'owner', command: action.command })
  expect((await sam.list()).json()).toEqual([])
  expect((await sam.recover(action)).statusCode).toBe(409)
  expect((await sam.recover(target(result.json()))).statusCode).toBe(409)
  expect((await sam.reserve({ ...first, ...target(result.json()) })).statusCode).toBe(409)
  const release = target(result.json())
  for (const reason of ['', '  ', 'x'.repeat(241), '\u200b']) {
    expect((await admin.release({ ...release, reason })).statusCode).toBe(400)
  }
  expect((await admin.release({ ...release, reason: 'Customer cancelled' })).statusCode).toBe(200)
  expect((await admin.list()).json()).toEqual([])
}, 30_000)

test('demo can recover its own untracked cart, cannot override reservations and clears stop recovery', async () => {
  const { app, sam } = await setup(false)
  expect((await app.inject('/api/menu')).json().cartRecovery).toBe(true)
  const first = order()
  await sam.reserve(first)
  const action = target(first)
  expect((await sam.release({ ...action, reason: 'Customer left' })).statusCode).toBe(403)
  const saved = await sam.recover(action)
  expect(saved.json()).toMatchObject({ owner: 'local-demo', service: 'Dine in', items: first.items })
  const edit = { ...first, ...target(saved.json()), service: 'Takeaway' }
  expect((await sam.reserve(edit)).statusCode).toBe(200)
  expect((await sam.list()).json()).toMatchObject([{ service: 'Takeaway' }])
  expect((await sam.recover(target(saved.json()))).statusCode).toBe(409)
  expect((await sam.reserve({ ...first, ...target(edit), items: [] })).statusCode).toBe(200)
  expect((await sam.list()).json()).toEqual([])
}, 30_000)
