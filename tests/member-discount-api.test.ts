import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { buildApp } from '../server/app'
import { withSessionCheck } from '../server/operator'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import { memberDiscountRequest } from '../shared/memberDiscount'
import { openStore } from '../server/store'
import { kitchenClock, mapCounter, operator } from './hold-cancellation-fixture'
import { owner, primary, search, session, verify } from './member-fixture'
import { identify, openDiscounts } from './member-discount-fixture'
import { setupBilling } from './billingFixture'

const method = 'POST' as const
const url = '/api/checkout/member-discount'

test('OB-03C-02 · strict request disallows prices, identity, payments and second discounts', () => {
  const request = search()
  const { basket } = request
  const payload = { basket, reviewRef: randomUUID() }
  for (const extra of [{ rateBps: 2000 }, { amount: 0 }, { tender: 'cash' }, { lookup: request.lookup }, { discountRef: randomUUID() }]) {
    expect(memberDiscountRequest.safeParse({ ...payload, ...extra }).success).toBe(false)
    expect(memberDiscountRequest.safeParse({ ...payload, basket: { ...basket, ...extra } }).success).toBe(false)
  }
})

async function setup(noOffers = false) {
  const store = noOffers ? await openStore(undefined, kitchenClock, false, undefined, false, undefined, practiceMembers)
    : await openDiscounts()
  const password = randomUUID()
  await store.directory.setup({ username: operator, password, operationId: randomUUID() })
  await store.directory.save({
    operationId: randomUUID(), username: 'chef', role: 'chef', active: true, password, revision: 1,
  }, operator)
  await setupBilling(store)
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const login = signIn(app, password)
  const headers = await login(operator)
  const find = search()
  const member = { method, url: '/api/checkout/member', headers }
  const first = await app.inject({ ...member, payload: find })
  const response = await app.inject({ ...member, payload: verify(find, first.json()) })
  expect(response.json().status).toBe('verified')
  return { app, login, headers, payload: { basket: find.basket, reviewRef: response.json().reviewRef } }
}

test('OB-03C-02 · route checks counter access, browser origin, exact session and payload before disclosure', async () => {
  const { app, login, headers, payload } = await setup()
  const request = { method, url, payload }
  expect((await app.inject(request)).statusCode).toBe(401)
  expect((await app.inject({ ...request, headers: await login('chef') })).statusCode).toBe(403)
  for (const extra of [{ origin: 'https://other.example' }, { 'sec-fetch-site': 'same-site' }]) {
    expect((await app.inject({ ...request, headers: { ...headers, ...extra } })).statusCode).toBe(403)
  }
  expect((await app.inject({ ...request, headers: { cookie: headers.cookie } })).statusCode).toBe(403)
  expect((await app.inject({ ...request, headers, url: url + '?price=0' })).statusCode).toBe(400)
  expect((await app.inject({ ...request, headers, payload: { ...payload, price: 0 } })).statusCode).toBe(400)
  const second = await login(operator)
  expect((await app.inject({ ...request, headers: second })).statusCode).toBe(409)
  const result = await app.inject({ ...request, headers })
  expect(result.headers['cache-control']).toBe('no-store')
  expect(result.statusCode).toBe(200)
  expect(result.json()).toMatchObject({ total: { payable: 19800, saving: 4200 } })
  expect(result.body).not.toMatch(/A7K92P|P4M8CX|5550103|5550104|fixture-owner|walletRevision|familyRevision/)
  await app.inject({ method, url: '/staff/sign-out', headers })
  expect((await app.inject({ ...request, headers })).statusCode).toBe(401)
}, 90000)

test('OB-03C-02 · a directory alone cannot supply a rate', async () => {
  const { app, headers, payload } = await setup(true)
  const result = await app.inject({ method, url, headers, payload })
  expect(result.statusCode).toBe(409)
  expect(result.body).not.toMatch(/rateBps|A7K92P|P4M8CX|0103|0104/)
}, 90000)

function signIn(app: ReturnType<typeof buildApp>, password: string) {
  return async (username: string) => {
    const result = await app.inject({ method, url: '/staff/sign-in', payload: { username, password } })
    expect(result.statusCode).toBe(200)
    return { cookie: String(result.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': result.json().context as string }
  }
}

test('OB-03C-02/04 · primary and family proofs differ but both see the same confirmed wallet allowance', async () => {
  const seen: string[] = []
  const store = await openDiscounts(query => {
    seen.push(query.primaryCard)
    return { ...practiceEntitlements(query)!, remaining: 275 }
  })
  onTestFinished(store.close)
  await mapCounter(store)
  const first = await identify(store)
  const family = await store.reviewMemberDiscount(first, owner, session)
  await store.reviewCounterMember({ action: 'end', ...first }, owner, session)
  const input = { ...search(first.basket), lookup: primary }
  const response = await store.reviewCounterMember(input, owner, session)
  if (response.status !== 'match') throw new Error('Expected primary comparison')
  const { reviewRef } = response
  await store.reviewCounterMember({ ...input, action: 'verify', matched: true, reviewRef }, owner, session)
  const quote = await store.reviewMemberDiscount({ basket: first.basket, reviewRef }, owner, session)
  expect(seen).toEqual([primary.value, primary.value])
  expect(quote.extra).toBe(275)
  expect(quote.total.saving).toBe(family.total.saving)
  expect(quote.quoteRef).not.toBe(family.quoteRef)
}, 90000)

test('OB-03C-02 · session revoked during pricing prevents disclosure and rolls back the audit entry', async () => {
  let current = true
  const store = await openDiscounts(query => {
    current = false
    return practiceEntitlements(query)
  })
  onTestFinished(store.close)
  await mapCounter(store)
  const input = await identify(store)
  let response!: Promise<unknown>
  withSessionCheck(() => current, () => {
    response = store.reviewMemberDiscount(input, owner, session)
  })
  await expect(response).rejects.toMatchObject({ statusCode: 403 })
  const { events } = await store.activity.read({ search: 'Member access' })
  expect(events.map(row => row.details).sort()).toEqual(['find · DPDP-1', 'verify · DPDP-1'])
}, 90000)
