import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { expect, onTestFinished, test } from 'vitest'
import {
  customerClock, customerInput, customerLookup, customerOwner, editCustomer, setupCustomers,
} from '../tests/customerFixture'
import { privacyNotice } from '../shared/customers'
import { buildApp } from './app'
import { createCustomerOtp } from './customerOtp'
import { openStore } from './store'

const base = '/api/customers'
const masked = { name: 'E', phone: '3210', contact: false, campaign: false }

async function login(app: FastifyInstance, password: string, username = String(customerOwner.username)) {
  const payload = { username, password }
  const reply = await app.inject({ method: 'POST', url: '/staff/sign-in', payload })
  expect(reply.statusCode).toBe(200)
  const cookie = String(reply.headers['set-cookie']).split(';')[0]
  return { cookie, 'x-aurvenik-session': String(reply.json().context) }
}

async function practice() {
  const store = await openStore(undefined, customerClock)
  const messages: { code: string; phone: string }[] = []
  const otp = createCustomerOtp({ clock: customerClock, deliver: async value => { messages.push(value) } })
  const app = buildApp(store, undefined, undefined, undefined, false, undefined, otp)
  onTestFinished(async () => {
    await app.close()
    await store.close()
  })
  const { password } = await setupCustomers(store)
  const profile = await store.customers.save(customerInput(), customerOwner)
  const headers = await login(app, password)
  const ref = { id: profile.id, revision: profile.revision }
  const codeRequest = { ...ref, consent: true, operationId: randomUUID() }
  const call = (path: string, payload: object, auth = headers) =>
    app.inject({ method: path ? 'POST' : 'PUT', url: base + path, headers: auth,
      payload: path === '/verify' ? payload : { ...payload, ...privacyNotice } })
  return { app, store, messages, profile, password, call, ref, codeRequest }
}

test('CUS-01/05 · reject unsigned, unauthorized and forged requests before revealing or changing records', async () => {
  const { app, call, store, messages, profile, codeRequest } = await practice()
  const payload = customerLookup(profile)
  expect((await app.inject({ method: 'POST', url: base + '/lookup', payload })).statusCode).toBe(401)
  const password = randomUUID()
  const { revision } = await store.directory.read()
  await store.directory.save({
    operationId: randomUUID(), revision, username: 'baker', active: true, password, role: 'chef',
  }, customerOwner.username)
  const baker = await login(app, password, 'baker')
  for (const path of ['/lookup', '', '/otp', '/verify']) {
    const reply = await call(path, payload, baker)
    expect(reply.statusCode).toBe(403)
    expect(reply.body).not.toContain(profile.profile.phone)
  }
  expect((await call('/lookup', { ...payload, consent: false })).statusCode).toBe(400)
  expect((await call('/otp', { ...codeRequest, consent: false })).statusCode).toBe(400)
  expect((await call('', { ...editCustomer(profile, {}), verifiedAt: profile.at })).statusCode).toBe(400)
  expect((await call('/verify', { ...codeRequest, verifiedAt: profile.at })).statusCode).toBe(400)
  expect(messages).toEqual([])
  expect((await call('/lookup', payload)).json()).toEqual({
    customer: { id: profile.id, revision: profile.revision, profile: masked }, orders: [],
  })
}, 60000)

test('CUS-05 · only the requesting session can apply a delivered code, once, with no code returned', async () => {
  const { app, call, store, messages, password, profile, ref, codeRequest } = await practice()
  const [first, duplicate] = await Promise.all([call('/otp', codeRequest), call('/otp', codeRequest)])
  expect(first.statusCode).toBe(200)
  expect(first.json()).toEqual({ challengeId: expect.any(String), expiresAt: expect.any(String) })
  expect(duplicate.json()).toEqual(first.json())
  expect(messages).toHaveLength(1)
  expect(messages[0].phone).toBe(profile.profile.phone)
  const attempt = { ...ref, operationId: randomUUID(), challengeId: first.json().challengeId, code: messages[0].code }
  const other = await login(app, password)
  expect((await call('/verify', attempt, other)).statusCode).toBe(409)
  const results = await Promise.all([call('/verify', attempt), call('/verify', attempt)])
  const saved = { id: profile.id, profile: masked, verifiedAt: profile.at, revision: 2 }
  expect(results.map(response => response.json())).toEqual([saved, saved])
  expect((await call('/verify', { ...attempt, operationId: randomUUID() })).statusCode).toBe(409)
  const { events } = await store.activity.read({ search: 'Customer record' })
  expect(events).toHaveLength(2)
  expect(events[0]).toMatchObject({ actor: customerOwner.username, details: 'verify · revision 2' })
  expect(JSON.stringify(events)).not.toContain(profile.profile.phone)
}, 60000)

test('CUS-05 · an edited number cancels the old proof and cannot receive a stale request', async () => {
  const { call, messages, profile, ref, codeRequest } = await practice()
  const send = await call('/otp', codeRequest)
  expect(send.statusCode).toBe(200)
  const changed = await call('', editCustomer(profile, { phone: '+447700900400' }))
  expect(changed.statusCode).toBe(200)
  expect((await call('/otp', { ...codeRequest, operationId: randomUUID() })).statusCode).toBe(409)
  const proof = { ...ref, operationId: randomUUID(), challengeId: send.json().challengeId, code: messages[0].code }
  expect((await call('/verify', proof)).statusCode).toBe(409)
  expect(messages).toHaveLength(1)
  expect(changed.json().profile.phone).toBe('0400')
  const lookup = await call('/lookup', { phone: '+447700900400', consent: true })
  expect(lookup.json().customer).toEqual(changed.json())
}, 60000)
