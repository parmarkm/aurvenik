import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { privacyNotice } from '../shared/customers'
import { customerInput, customerOwner, setupCustomers } from '../tests/customerFixture'
import { buildApp } from './app'
import { createCustomerOtp, type Delivery } from './customerOtp'
import { openStore } from './store'

async function practice(deliver?: Delivery) {
  const store = await openStore()
  const otp = createCustomerOtp({ deliver })
  const app = buildApp(store, undefined, undefined, undefined, false, undefined, otp)
  onTestFinished(async () => { await app.close(); await store.close() })
  const { password } = await setupCustomers(store)
  const { revision } = await store.directory.read()
  const login = async (username: string) => {
    const reply = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(reply.statusCode).toBe(200)
    const cookie = String(reply.headers['set-cookie']).split(';')[0]
    const headers = { cookie, 'x-aurvenik-session': String(reply.json().context) }
    return (action: string, payload: object) => app.inject({
      method: action ? 'POST' : 'PUT', url: '/api/customers' + action, headers, payload,
    })
  }
  const user = { username: 'counter', password, role: 'cashier' as const, active: true }
  await store.directory.save({ ...user, operationId: randomUUID(), revision }, customerOwner.username)
  return { store, owner: await login(customerOwner.username), cashier: await login(user.username) }
}

const visitor = () => customerInput({ email: 'profile@example.invalid', birthday: '03-08', campaign: true })
const permission = { ...privacyNotice, consent: true }
const find = { phone: visitor().profile.phone, ...permission }

test('DP-01 · old clients and missing or stale notice evidence cannot search, save or send', async () => {
  const { owner, store } = await practice()
  const request = visitor()
  for (const bad of [{}, { ...privacyNotice, adult: false }, { ...privacyNotice, notice: 'past' }]) {
    expect((await owner('/lookup', { phone: find.phone, consent: true, ...bad })).statusCode).toBe(400)
    expect((await owner('', { ...request, ...bad })).statusCode).toBe(400)
    const otp = { operationId: randomUUID(), id: request.id, revision: 1, consent: true, ...bad }
    expect((await owner('/otp', otp)).statusCode).toBe(400)
  }
  const { events } = await store.activity.read({ search: 'Customer' })
  expect(events).toEqual([])
  expect((await owner('/lookup', find)).json()).toEqual({ customer: null, orders: [] })
}, 60000)

test('DP-02 · lookup and save have a masked allow-list, history and details require fresh permission', async () => {
  const { owner, cashier, store } = await practice()
  const input = visitor()
  const saved = await owner('', { ...input, ...privacyNotice })
  const ref = { id: input.id, revision: 1 }
  const summary = { ...ref, profile: { name: 'E', phone: '3210', campaign: true, contact: false } }
  expect(saved.json()).toEqual(summary)
  const lookup = await cashier('/lookup', find)
  expect(lookup.json()).toEqual({ customer: summary, orders: [] })
  for (const path of ['/details', '/history']) {
    await checkReview(cashier, path, ref)
  }
  const audit = await store.activity.read({ search: 'Customer access' })
  expect(audit.events.map(x => x.details)).toEqual(['history · DPDP-1', 'details · DPDP-1', 'lookup · DPDP-1'])
  expect(audit.events.every(x => x.actor === 'counter')).toBe(true)
  for (const secret of [input.id, find.phone, input.profile.name, input.profile.email!]) {
    expect(JSON.stringify(audit)).not.toContain(secret)
  }
}, 60000)

type Call = Awaited<ReturnType<typeof practice>>['cashier']

async function checkReview(call: Call, path: string, ref: { id: string; revision: number }) {
  expect((await call(path, ref)).statusCode).toBe(400)
  expect((await call(path, { ...ref, ...permission, consent: false })).statusCode).toBe(400)
  expect((await call(path, { ...ref, ...permission, revision: 2 })).statusCode).toBe(409)
  const result = await call(path, { ...ref, ...permission })
  expect(result.headers['cache-control']).toBe('no-store')
  if (path === '/history') expect(result.json()).toEqual([])
  else expect(result.json().profile).toEqual(visitor().profile)
}

async function pendingSend() {
  let started!: (code: string) => void
  let complete!: () => void
  const entered = new Promise<string>(resolve => { started = resolve })
  const release = new Promise<void>(resolve => { complete = resolve })
  const { cashier, owner } = await practice(async ({ code }) => {
    started(code)
    await release
  })
  return { cashier, owner, entered, complete }
}

test('DP-03 · Owner approval waits for a pending send and invalidates it, including after retry', async () => {
  const { cashier, owner, entered, complete } = await pendingSend()
  const input = { ...visitor(), ...privacyNotice }
  const ref = { id: input.id, revision: 1 }
  const erase = { ...ref, identityChecked: true, retentionChecked: true, confirmed: true, operationId: randomUUID() }
  expect((await owner('', input)).statusCode).toBe(200)
  expect((await cashier('/erase', erase)).statusCode).toBe(403)
  expect((await owner('/erase', { ...erase, retentionChecked: false })).statusCode).toBe(400)
  const sent = cashier('/otp', { ...ref, operationId: randomUUID(), ...permission }).then(reply => reply.json())
  const code = await entered
  const approved = owner('/erase', erase).then(reply => reply.json())
  complete()
  expect(await approved).toEqual({ erased: true })
  expect((await owner('/erase', erase)).json()).toEqual({ erased: true })
  const confirm = { ...ref, operationId: randomUUID(), code, challengeId: (await sent).challengeId }
  expect((await cashier('/verify', confirm)).statusCode).toBe(409)
  expect((await owner('', input)).statusCode).toBe(409)
  expect((await cashier('/lookup', find)).json()).toEqual({ customer: null, orders: [] })
}, 60000)

test('DP-02 · withdrawal requires no profile read and returns no optional fields', async () => {
  const { store, owner, cashier } = await practice()
  const input = visitor()
  await owner('', { ...input, ...privacyNotice })
  const changes = {
    ...permission, operationId: randomUUID(), id: input.id, revision: 1, contact: false, campaign: false,
  }
  const submit = (update: object) => cashier('/permissions', { ...changes, ...update })
  expect((await submit({ profile: input.profile })).statusCode).toBe(400)
  const first = await submit({})
  expect(first.statusCode).toBe(200)
  expect(first.json().profile).toEqual({ name: 'E', phone: '3210', contact: false, campaign: false })
  expect((await submit({})).json()).toEqual(first.json())
  expect((await submit({ campaign: true })).statusCode).toBe(409)
  expect((await submit({ operationId: randomUUID() })).statusCode).toBe(409)
  const stored = await store.customers.target({ id: input.id, revision: 2 }, customerOwner)
  expect(stored.profile).toEqual({ ...input.profile, campaign: false })
  expect((await store.activity.read({ search: 'Customer access' })).events).toEqual([])
}, 60_000)
