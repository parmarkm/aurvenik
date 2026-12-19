import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { AdviceBook } from '../shared/advice/types'
import { staffRoles, type StaffRole } from '../shared/staff'
import { buildApp } from './app'
import { openStore } from './store'

const route = '/api/production-advice'
const review = route + '/review'
const scenario = { productId: 'bread', target: 3 }
const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info', requiresKey: true } as const
const password = randomUUID()
const salt = randomBytes(16)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const accounts = staffRoles.map(role => ({ role, username: role, verifier }))
const token = 'advice-test-only'

async function signIn(app: FastifyInstance, username: StaffRole) {
  const signIn = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  expect(signIn.statusCode).toBe(200)
  const cookie = String(signIn.headers['set-cookie']).split(';')[0]
  const headers = { cookie, 'x-aurvenik-session': signIn.json().context }
  return (url: string, payload: object) => app.inject({ method: 'POST', url, headers, payload })
}

function endpoint() {
  const state = { priorities: ['shortage'], onChat: async () => {} }
  const request = vi.fn<typeof fetch>(async (url, init) => {
    if (new Headers(init?.headers).get('Authorization') !== 'Bearer ' + token) return new Response(null, { status: 401 })
    if (String(url) === config.baseUrl + '/model/info') return Response.json({ data: [{ model_name: 'default' }] })
    if (String(url) !== config.baseUrl + '/v1/chat/completions') return new Response(null, { status: 404 })
    await state.onChat()
    const content = JSON.stringify({ priorities: state.priorities })
    return Response.json({ choices: [{ message: { content } }] })
  })
  vi.stubGlobal('fetch', request)
  return { request, state }
}

async function fixture(enabled = true) {
  let time = Date.parse('2026-12-19T06:00:00Z')
  const store = await openStore(undefined, () => new Date(time), true)
  const advance = () => { time += 60_000 }
  const keys = { read: vi.fn(async () => token), save: vi.fn() }
  const app = buildApp(store, enabled ? config : undefined, keys, { secure: false, accounts })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close(); await store.close() })
  const post = await signIn(app, 'chef')
  const snapshot = async () => {
    const response = await post(route, { scenario })
    expect(response.statusCode).toBe(200)
    const { revision, rows } = response.json<AdviceBook>()
    expect(rows.find(row => row.productId === scenario.productId)?.findings).toContain('shortage')
    return { revision, scenario, productId: scenario.productId }
  }
  return { store, keys, app, post, snapshot, advance, ...endpoint() }
}

test('only authenticated production roles can read advice or ask the model to review it', async () => {
  const { app, snapshot, request, keys } = await fixture(false)
  const input = await snapshot()
  for (const url of [route, review]) {
    const response = await app.inject({ method: 'POST', url, payload: url === route ? {} : input })
    expect(response.statusCode).toBe(401)
  }
  for (const role of staffRoles) {
    const post = await signIn(app, role)
    const allowed = ['admin', 'executive-chef', 'chef'].includes(role)
    expect((await post(route, {})).statusCode).toBe(allowed ? 200 : 403)
    expect((await post(review, input)).statusCode).toBe(allowed ? 503 : 403)
  }
  expect(request).not.toHaveBeenCalled()
  expect(keys.read).not.toHaveBeenCalled()
}, 30_000)

test('invalid scenarios, client-supplied findings and stale estimates stop before inference', async () => {
  const { post, snapshot, request, store } = await fixture()
  const input = await snapshot()
  for (const target of [-1, 2.5, '4', 10000]) {
    expect((await post(route, { scenario: { ...scenario, target } })).statusCode).toBe(400)
  }
  expect((await post(review, { ...input, findings: ['mix'] })).statusCode).toBe(400)
  expect((await post(review, { ...input, scenario: { ...scenario, target: 5 } })).statusCode).toBe(409)
  await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Wheat flour', quantity: 800 }, 'chef')
  expect((await post(review, input)).statusCode).toBe(409)
  expect(request).not.toHaveBeenCalled()
}, 30_000)

test('a default model can prioritise verified facts, cannot add claims, and never changes the business records', async () => {
  const { post, snapshot, request, store, keys, state, advance } = await fixture()
  const input = await snapshot()
  advance()
  const before = await store.productionAdvice()
  expect(await snapshot()).toEqual(input)
  expect(request).not.toHaveBeenCalled()
  const response = await post(review, input)
  expect(response.statusCode).toBe(200)
  expect(response.json()).toEqual({ priorities: ['shortage'] })
  expect(keys.read).toHaveBeenCalledExactlyOnceWith(config.baseUrl)
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toMatchObject({ model: 'default' })
  state.priorities = ['covered']
  expect((await post(review, input)).statusCode).toBe(503)
  expect(await store.productionAdvice()).toEqual(before)
  expect((await store.batches.read()).plans).toEqual([])
  expect((await store.inventory.read()).movements).toEqual([])
  expect(keys.save).not.toHaveBeenCalled()
}, 30_000)

test('a delivery during inference invalidates even a valid model ranking', async () => {
  const { post, snapshot, store, state } = await fixture()
  const input = await snapshot()
  state.onChat = async () => {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Wheat flour', quantity: 500 }, 'chef')
  }
  const response = await post(review, input)
  expect(response.statusCode).toBe(409)
  expect(response.json()).not.toHaveProperty('priorities')
  expect((await store.inventory.read()).movements).toHaveLength(1)
}, 30_000)
