import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import { memberDiscountRequest, memberDiscountResult } from '../shared/memberDiscount'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { owner, search, session, verify } from './member-fixture'
import { identify, openDiscounts } from './member-discount-fixture'
import { price, testDiscount } from './total-fixture'

const stale = { statusCode: 409 }

type Counter = Awaited<ReturnType<typeof openDiscounts>>
async function rejectChanges(store: Counter, payload: ReturnType<typeof memberDiscountRequest.parse>) {
  const { basket } = payload
  await expect(store.reviewMemberDiscount(payload, owner, randomUUID())).rejects.toMatchObject(stale)
  await expect(store.reviewMemberDiscount(payload, { ...owner, role: 'cashier' }, session)).rejects.toMatchObject({ statusCode: 403 })
  await expect(store.reviewMemberDiscount({ ...payload, reviewRef: randomUUID() }, owner, session)).rejects.toMatchObject(stale)
  for (const changes of [{ ...basket, items: [{ productId: 'bread', quantity: 1 }] }, { ...basket, holdRevision: 1 }]) {
    await expect(store.reviewMemberDiscount({ ...payload, basket: changes }, owner, session)).rejects.toMatchObject(stale)
  }
}

test('OB-03C-02 · deny unverified or ended checks, altered order, stale menu, forged claims, scope and stacking', async () => {
  let stack = false
  const store = await openDiscounts(undefined, kitchenClock, practiceMembers, async q => stack ? testDiscount(q) : undefined)
  onTestFinished(store.close)
  await mapCounter(store)
  const request = search()
  const { basket } = request
  const comparison = verify(request, await store.reviewCounterMember(request, owner, session))
  const payload = { basket, reviewRef: comparison.reviewRef }
  const quote = () => store.reviewMemberDiscount(payload, owner, session)
  await expect(quote()).rejects.toMatchObject(stale)
  await store.reviewCounterMember(comparison, owner, session)
  expect((await quote()).total.saving).toBe(4200)
  await rejectChanges(store, payload)
  stack = true
  await expect(quote()).rejects.toMatchObject(stale)
  stack = false
  await store.reviewCounterMember({ action: 'end', ...payload }, owner, session)
  await expect(quote()).rejects.toMatchObject(stale)
  const original = await identify(store)
  await price(store, 'coffee', 15000)
  await expect(store.reviewMemberDiscount(original, owner, session)).rejects.toMatchObject({ statusCode: 412 })
}, 90000)

async function changingEvidence() {
  const state = { primary: 1, presenter: 1, family: 1, policy: 1, wallet: 1, missing: false, offline: false }
  let now = new Date('2026-12-31T18:29:50Z')
  const store = await openDiscounts(q => {
    if (state.missing) return
    return { ...practiceEntitlements(q)!, policyRevision: state.policy, walletRevision: state.wallet }
  }, () => now, scope => {
    if (state.offline) throw new Error('private reader details')
    return practiceMembers(scope).map(row => ({
      ...row, familyRevision: state.family, revision: row.card === row.primaryCard ? state.primary : state.presenter,
    }))
  })
  return { store, state, setTime: (value: string) => { now = new Date(value) } }
}

test('OB-03C-02 · reject changed wallet, policy, presenter, primary, family, local outage and expired proof', async () => {
  const { store, state, setTime } = await changingEvidence()
  onTestFinished(store.close)
  await mapCounter(store)
  const input = await identify(store)
  const first = await store.reviewMemberDiscount(input, owner, session)
  expect(first.seconds).toBe(10)
  const review = () => store.reviewMemberDiscount({ ...input, previousQuote: first.quoteRef }, owner, session)
  for (const field of ['primary', 'presenter', 'family', 'policy', 'wallet'] as const) {
    state[field]++
    await expect(review()).rejects.toMatchObject(stale)
    state[field]--
  }
  state.offline = true
  await expect(review()).rejects.toThrow(/^Check the member/)
  state.offline = false
  state.missing = true
  await expect(review()).rejects.toMatchObject(stale)
  state.missing = false
  expect(await review()).toEqual(first)
  setTime('2026-12-31T18:30:00Z')
  await expect(review()).rejects.toMatchObject(stale)
  setTime('2026-12-31T18:34:50Z')
  await expect(store.reviewMemberDiscount(input, owner, session)).rejects.toMatchObject(stale)
}, 90000)

function inspect(store: Counter) {
  return Promise.all([store.today(), store.books.books(), store.inventory.read(), store.stock.read(), store.holds.list()])
}

test('OB-03C-04 · independent cap source, concurrent and lost replies keep store unchanged and access redacted', async () => {
  const store = await openDiscounts(q => ({ ...practiceEntitlements(q)!, remaining: 500 }))
  onTestFinished(store.close)
  await mapCounter(store)
  const input = await identify(store)
  const inspectBefore = await inspect(store)
  const quote = () => store.reviewMemberDiscount(input, owner, session)
  await quote()
  const [one, two] = await Promise.all([quote(), quote()])
  expect(memberDiscountResult.parse(one)).toEqual(two)
  expect(one).toMatchObject({
    lifetime: 1800, potential: 900, extra: 500, remaining: 500, total: {
      saving: 2300, original: 18000, payable: 15700, rateBps: 1750,
      lines: [{ eligible: true, saving: 1700 }, { eligible: false, saving: 600 }],
    },
  })
  expect(one.total).not.toHaveProperty('gst')
  expect(await inspect(store)).toEqual(inspectBefore)
  const { events } = await store.activity.read({ search: 'Member access' })
  expect(events.filter(row => row.details === 'discount · DPDP-1')).toHaveLength(3)
  expect(JSON.stringify([one, events])).not.toMatch(/A7K92P|92P|P4M8CX|5550103|5550104|walletRevision|primaryCard/)
  expect((await store.reviewCounterTotal(input.basket, owner.username)).payable).toBe(18000)
}, 90000)

test('OB-03C-02 · restart requires a fresh comparison and prevents quote reuse', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-quote-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const start = () => openDiscounts(undefined, kitchenClock, practiceMembers, undefined, dir)
  const store = await start()
  const input = await (async () => {
    try {
      await mapCounter(store)
      const payload = await identify(store)
      const receipt = await store.reviewMemberDiscount(payload, owner, session)
      return { ...payload, previousQuote: receipt.quoteRef }
    } finally { await store.close() }
  })()
  const next = await start()
  onTestFinished(next.close)
  await expect(next.reviewMemberDiscount(input, owner, session)).rejects.toMatchObject(stale)
  const fresh = await identify(next, input.basket)
  expect((await next.reviewMemberDiscount(fresh, owner, session)).quoteRef).not.toBe(input.previousQuote)
}, 90000)

test('OB-03C-02 · foreign outlet and changed hold fail before disclosing a discount', async () => {
  const store = await openDiscounts()
  onTestFinished(store.close)
  const foreign = kitchenOrder('Old')
  await store.holds.hold(foreign.hold, operator)
  await mapCounter(store)
  const denied = { reviewRef: randomUUID(), basket: { ...foreign.basket, holdRevision: 0 } }
  await expect(store.reviewMemberDiscount(denied, owner, session)).rejects.toMatchObject({ statusCode: 403 })
  const { hold, basket, amendment } = kitchenOrder()
  await store.holds.hold(hold, operator)
  const input = await identify(store, { ...basket, holdRevision: 0 })
  expect((await store.reviewMemberDiscount(input, owner, session)).total.saving).toBe(4200)
  await store.holds.amend(amendment, operator)
  await expect(store.reviewMemberDiscount(input, owner, session)).rejects.toMatchObject(stale)
}, 90000)
