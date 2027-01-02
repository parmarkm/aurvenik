import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import type { StaffIdentity } from '../shared/staff'
import { buildSignedInApp } from './fixture-app'
import { access, approval, barista, cook, practice } from './kitchen-progress-fixture'

const url = '/api/holds/kitchen'
const detail = url + '/1'
const put = { method: 'PUT', url } as const

async function managed() {
  const team = await practice()
  const app = buildApp(team.store)
  onTestFinished(() => app.close())
  async function login(user: StaffIdentity) {
    const payload = await access(team, user)
    const result = await app.inject({ method: 'POST', url: '/staff/sign-in', payload })
    expect(result.statusCode).toBe(200)
    return { cookie: String(result.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': String(result.json().context) }
  }
  async function ticket(headers: Awaited<ReturnType<typeof login>>) {
    const response = await app.inject({ url: detail, headers })
    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.body).not.toMatch(/label|price|customer|total|24000/i)
    return response.json()
  }
  return { ...team, app, login, ticket }
}

test('OB-02F F3 · all three routes require sign-in and current counter, and a review must be confirmed explicitly', async () => {
  const { app, login, read } = await managed()
  const headers = await login(cook)
  const input = approval(await read(cook), 'start')
  for (const request of [{ url }, { url: detail }, { ...put, payload: input }]) {
    expect((await app.inject(request)).statusCode).toBe(401)
    for (const override of [{ origin: 'https://example.invalid' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' }]) {
      expect((await app.inject({ ...request, headers: { ...headers, ...override } })).statusCode).toBe(403)
    }
  }
  for (const id of ['0', '-2', '1.5', '2147483648', 'Table-4']) {
    expect((await app.inject({ url: url + '/' + id, headers })).statusCode).toBe(400)
  }
  const send = (payload: object) => app.inject({ ...put, headers, payload })
  for (const extra of [{ confirmed: false }, { confirmed: undefined }, { actor: 'owner' }, { action: 'served' },
    { proof: '' }, { number: 0 }, { number: '1' }, { operationId: 'invalid' }, { paid: true }, { outlet: 'CAF' }]) {
    expect((await send({ ...input, ...extra })).statusCode).toBe(400)
  }
  expect((await send({ ...input, proof: 'a'.repeat(64) })).statusCode).toBe(409)
  expect((await read()).stage).toBe('received')
  expect((await app.inject({ method: 'POST', url: '/staff/sign-out', headers })).statusCode).toBe(200)
  expect((await send(input)).statusCode).toBe(401)
})

test('OB-02F F3 · production and counter staff share one KOT and only receive their own permitted action', async () => {
  const { app, login, pay, store, read, ticket } = await managed()
  const chef = await login(cook)
  const counter = await login(barista)
  const queue = await app.inject({ url, headers: counter })
  expect(queue.headers['cache-control']).toBe('no-store')
  expect(queue.json()).toMatchObject([{ stage: 'received', number: 1 }])
  expect(queue.body).not.toMatch(/label|price|customer|total|24000|proof/i)
  expect((await ticket(counter)).proof).toBeUndefined()
  for (const action of ['start', 'ready'] as const) {
    const payload = approval(await ticket(chef), action)
    expect((await app.inject({ ...put, headers: counter, payload })).statusCode).toBe(403)
    const result = await app.inject({ ...put, headers: chef, payload })
    expect(result.json()).toMatchObject({ action, number: 1, revision: 0 })
  }
  await pay()
  expect((await ticket(chef)).proof).toBeUndefined()
  const payload = approval(await ticket(counter), 'handoff')
  expect((await app.inject({ ...put, headers: chef, payload })).statusCode).toBe(403)
  const exchange = await app.inject({ ...put, headers: counter, payload })
  expect(exchange.statusCode).toBe(200)
  expect(exchange.headers['cache-control']).toBe('no-store')
  expect(await ticket(chef)).toEqual(await read())
  expect((await store.activity.read({ search: payload.operationId })).events).toMatchObject([{ actor: barista.username }])
})

test('OB-02F F3 · neither helper can view the queue or act with a captured approval', async () => {
  const { app, login, read } = await managed()
  for (const role of ['dispatch-helper', 'receiving-helper'] as const) {
    const headers = await login({ username: role, role })
    const payload = approval(await read(), 'start')
    for (const request of [{ url }, { url: detail }, { ...put, payload }]) {
      expect((await app.inject({ ...request, headers })).statusCode).toBe(403)
    }
  }
  expect((await read()).stage).toBe('received')
})

test('OB-02F F3 · an older adapter keeps ordinary holds available with no progress operation', async () => {
  const { store, read } = await practice()
  const app = buildSignedInApp({ ...store, holds: { ...store.holds, kitchen: undefined } })
  onTestFinished(() => app.close())
  expect((await app.inject('/api/holds')).json()).toHaveLength(1)
  const payload = approval(await read(), 'start')
  for (const request of [{ url }, { url: detail }, { ...put, payload }]) {
    expect((await app.inject(request)).statusCode).toBe(409)
  }
  expect((await read()).stage).toBe('received')
})
