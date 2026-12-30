import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { buildSignedInApp } from './fixture-app'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'

async function setup() {
  const store = await openStore(undefined, kitchenClock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  await mapCounter(store)
  const { hold, orderId, amendment, cancel } = kitchenOrder()
  await store.holds.hold(hold)
  const review = '/api/holds/' + orderId + '/cancellation-review'
  const read = '/api/holds/cancellations/'
  const submit = { method: 'POST', url: '/api/holds/cancel', payload: cancel() } as const
  const discard = { method: 'POST', url: '/api/holds/discard', payload: { operationId: orderId } } as const
  return { app, store, review, read, submit, discard, amendment }
}

test('OB-02B-03 sibling sites and mismatched origins cannot use either cancellation path', async () => {
  const { app, store, review, read, submit, discard } = await setup()
  const sibling = { 'sec-fetch-site': 'same-site' }
  const different = { origin: 'https://example.invalid' }
  for (const headers of [sibling, different]) {
    for (const request of [{ url: review }, { url: read + '0001' }, submit, discard]) {
      expect((await app.inject({ ...request, headers })).statusCode).toBe(403)
    }
  }
  expect(await store.holds.list()).toHaveLength(1)
})

test('OB-02B-02/03 strict request and two read paths use the authenticated operator and no-store', async () => {
  const { app, store, review, read, submit } = await setup()
  for (const key of ['-1', '0', '0000', '2147483648', '00000000001', 'Table-4']) {
    expect((await app.inject(read + key)).statusCode).toBe(400)
  }
  for (const changed of [{ actor: operator }, { expectedRevision: -1 }, { operationId: submit.payload.orderId }, { label: 'Table 4' }]) {
    expect((await app.inject({ ...submit, payload: { ...submit.payload, ...changed } })).statusCode).toBe(400)
  }
  const headers = { 'sec-fetch-site': 'cross-site' }
  expect((await app.inject({ ...submit, headers })).statusCode).toBe(403)
  expect((await app.inject({ url: review, headers })).statusCode).toBe(403)
  const reviewed = await app.inject(review)
  expect(reviewed.json()).toMatchObject({ ticket: { number: 1 }, revision: 0, outlet: 'CAF', reservedUnits: 0 })
  expect(reviewed.headers['cache-control']).toBe('no-store')
  const result = await app.inject(submit)
  expect(result.json()).toMatchObject({ operationId: submit.payload.operationId, number: 1, outlet: 'CAF' })
  for (const key of ['0001', submit.payload.operationId]) {
    const reprint = await app.inject(read + key)
    expect(reprint.json()).toEqual(result.json())
    expect(reprint.headers['cache-control']).toBe('no-store')
  }
  expect((await store.activity.read({ search: submit.payload.operationId })).events).toMatchObject([{ actor: operator }])
})

test('OB-02B-06 two old callers discard the latest revision with one notice and unchanged reply', async () => {
  const { app, store, read, submit, discard, amendment } = await setup()
  await store.holds.amend(amendment, operator)
  const old = () => app.inject(discard)
  const both = await Promise.all([old(), old()])
  for (const reply of both) expect(reply.json()).toEqual(discard.payload)
  const notice = (await app.inject(read + '1')).json()
  expect(notice).toMatchObject({ number: 1, outlet: 'CAF', revision: 1 })
  expect((await app.inject(submit)).statusCode).toBe(409)
  expect((await app.inject(read + notice.operationId)).json()).toEqual(notice)
  expect((await store.activity.read({ search: 'Held order discarded' })).events).toMatchObject([{ actor: operator }])
  expect(await store.holds.list()).toEqual([])
})

test('OB-02B-03 unsigned requests never reach private reads, cancellations or legacy discard', async () => {
  const { store, review, read, submit, discard } = await setup()
  const app = buildApp(store)
  onTestFinished(async () => { await app.close() })
  for (const request of [{ url: review }, { url: read + randomUUID() }, submit, discard]) {
    expect((await app.inject(request)).statusCode).toBe(401)
  }
  expect(await store.holds.list()).toHaveLength(1)
})
