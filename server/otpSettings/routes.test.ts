import { privacyNotice } from '../../shared/customers'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { expect, onTestFinished, test, vi } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import { customerInput, customerOwner, setupCustomers } from '../../tests/customerFixture'
import { buildApp } from '../app'
import { openStore } from '../store'

const config = '/api/settings/otp'
const status = '/api/customers/otp'
const confirm = '/api/customers/verify'
const gateway = { url: 'https://gateway.example.invalid/send', token: randomUUID() }
const enable = (revision: number) => ({ ...gateway, enabled: true, operationId: randomUUID(), revision })
const disable = (revision: number) => ({ enabled: false, operationId: randomUUID(), revision })

async function login(app: FastifyInstance, username: string, password: string) {
  const payload = { username, password }
  const response = await app.inject({ method: 'POST', url: '/staff/sign-in', payload })
  expect(response.statusCode).toBe(200)
  const cookie = String(response.headers['set-cookie']).split(';')[0]
  const headers = { cookie, 'x-aurvenik-session': String(response.json().context) }
  return {
    get: (url: string) => app.inject({ method: 'GET', url, headers }),
    put: (payload: object) => app.inject({ method: 'PUT', url: config, headers, payload }),
    post: (url: string, payload: object) => app.inject({ method: 'POST', url, headers, payload }),
  }
}

async function counter(legacy = false) {
  const store = await openStore()
  const app = buildApp(store, undefined, undefined, undefined, false, undefined, legacy ? gateway : undefined)
  const send = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
  vi.stubGlobal('fetch', send)
  onTestFinished(async () => {
    vi.unstubAllGlobals()
    await app.close()
    await store.close()
  })
  const { password } = await setupCustomers(store)
  const owner = await login(app, customerOwner.username, password)
  const { revision } = await store.directory.read()
  const staff = { username: 'cafe-counter', role: 'cafe' as const, password: randomUUID() }
  await store.directory.save({ ...staff, operationId: randomUUID(), revision, active: true }, customerOwner.username)
  const cafe = await login(app, staff.username, staff.password)
  const profile = await store.customers.save(customerInput(), customerOwner)
  const ref = { id: profile.id, revision: profile.revision }
  return { app, store, owner, cafe, send, ref }
}

test('OTP-01 · only the Owner can view or modify configuration. Staff see the operating subset', async () => {
  const { app, store, cafe, owner, send } = await counter()
  expect((await app.inject(config)).statusCode).toBe(401)
  await store.settings.write('general', { ...defaultSettings.general, defaultService: 'Takeaway' })
  for (const url of [config, '/api/settings']) expect((await cafe.get(url)).statusCode).toBe(403)
  expect((await cafe.put(enable(0))).statusCode).toBe(403)
  const preferences = await cafe.get('/api/counter/preferences')
  expect(preferences.json()).toEqual({
    ai: { enabled: false }, general: { defaultService: 'Takeaway' }, branding: { primaryLogo: defaultSettings.branding.primaryLogo },
  })
  expect((await cafe.get(status)).json()).toEqual({ enabled: false })
  const saved = await owner.put(enable(0))
  expect(saved.json()).toEqual({ url: gateway.url, hasToken: true, revision: 1, enabled: true })
  expect((await owner.get(config)).json()).toEqual(saved.json())
  expect((await owner.get('/api/settings')).body).not.toContain(gateway.url)
  expect((await cafe.get(status)).json()).toEqual({ enabled: true })
  expect((await cafe.get('/api/counter/preferences')).json()).toEqual(preferences.json())
  expect(send).not.toHaveBeenCalled()
}, 60000)

test('OTP-02/03 · validate private input server-side and never forward a saved credential to a new URL', async () => {
  const { owner, send } = await counter()
  for (const fields of [{ token: undefined }, { url: 'http://gateway.invalid' }, { token: 'Bearer private' }]) {
    const result = await owner.put({ ...enable(0), ...fields })
    expect(result.statusCode).toBe(400)
    expect(result.body).not.toContain(gateway.token)
  }
  const approval = enable(0)
  expect((await owner.put(approval)).statusCode).toBe(200)
  expect((await owner.put(approval)).json().revision).toBe(1)
  expect((await owner.put({ ...approval, token: randomUUID() })).statusCode).toBe(409)
  const edit = { ...enable(1), token: undefined, url: gateway.url + '/changed' }
  expect((await owner.put(edit)).statusCode).toBe(400)
  expect((await owner.get(config)).json().url).toBe(gateway.url)
  expect(send).not.toHaveBeenCalled()
}, 60000)

type Counter = Awaited<ReturnType<typeof counter>>

async function issue({ cafe, ref, send }: Counter) {
  const payload = { ...ref, ...privacyNotice, consent: true, operationId: randomUUID() }
  const reply = await cafe.post(status, payload)
  expect(reply.statusCode).toBe(200)
  const [url, init] = send.mock.calls.at(-1)!
  const { code } = JSON.parse(String(init?.body))
  const proof = { ...ref, challengeId: reply.json().challengeId, operationId: randomUUID(), code }
  return { proof, url: String(url), auth: new Headers(init?.headers).get('authorization') }
}

test('OTP-04/05 · disable overrides startup, invalidates proof and requires setup before a new send', async () => {
  const practice = await counter(true)
  const { owner, cafe, ref, send } = practice
  expect((await owner.get(config)).json()).toEqual({ revision: 0, enabled: true, url: gateway.url, hasToken: true })
  const old = await issue(practice)
  expect((await owner.put(disable(0))).json()).toEqual({ revision: 1, enabled: false, url: '', hasToken: false })
  expect((await cafe.get(status)).json()).toEqual({ enabled: false })
  expect((await cafe.post(confirm, old.proof)).statusCode).toBe(503)
  const payload = { ...ref, ...privacyNotice, consent: true, operationId: randomUUID() }
  expect((await cafe.post(status, payload)).statusCode).toBe(503)
  expect(send).toHaveBeenCalledTimes(1)
  const next = { ...enable(1), url: 'https://new.example.invalid/send', token: randomUUID() }
  expect((await owner.put(next)).statusCode).toBe(200)
  expect((await cafe.post(confirm, old.proof)).statusCode).toBe(409)
  const current = await issue(practice)
  expect(current.url).toBe(next.url)
  expect(current.auth).toBe('Bearer ' + next.token)
  expect((await cafe.post(confirm, current.proof)).json().verifiedAt).toBeTruthy()
  expect(send).toHaveBeenCalledTimes(2)
}, 60000)
