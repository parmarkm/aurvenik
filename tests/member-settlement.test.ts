import { reviewed, stockCoffee } from './cleared-sale'
import { preparePracticeStock } from '../server/store/practiceStock'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { openDiscounts, identify } from './member-discount-fixture'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { owner, session, primary, search, verify } from './member-fixture'
import { order } from './posSetup'

type Counter = Awaited<ReturnType<typeof openDiscounts>>
const coffee = () => ({ ...order('coffee', 'bread'), menuRevision: 0 })

async function reserve(store: Counter, basket = coffee()) {
  const cartCommand = randomUUID()
  await store.stock.reserve({ command: cartCommand, orderId: basket.operationId, items: basket.items, service: basket.service }, operator)
  return { ...basket, cartCommand }
}

async function prepare(store: Counter, initial = coffee()) {
  const { reviewRef } = await identify(store, { ...initial, items: [] })
  const basket = await reserve(store, initial)
  const { quoteRef } = await store.reviewMemberDiscount({ basket, reviewRef }, owner, session)
  return { ...await reviewed(store, basket, operator), member: { reviewRef, quoteRef } }
}

test('D1/D2/D3 · pre-cart scan stays private, edit invalidates price and the shared allowance moves once', async () => {
  const store = await openDiscounts()
  onTestFinished(store.close)
  await mapCounter(store)
  await stockCoffee(store)
  await preparePracticeStock(store)
  const bill = await prepare(store)
  const changed = { ...bill, items: [{ productId: 'coffee', quantity: 2 }] }
  const pay = (input: typeof bill, key = session) => store.checkout(input, operator, key)
  await expect(pay(changed)).rejects.toMatchObject({ statusCode: 409 })
  await expect(pay(bill, randomUUID())).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.posBilling.check({ ...bill, tender: { cash: 18000 } }, operator, session)).rejects.toThrow()
  expect((await store.today()).count).toBe(0)
  const next = await reserve(store)
  const request = search(next)
  const find = await store.reviewCounterMember({ ...request, lookup: primary }, owner, session)
  const linked = { ...verify(request, find), lookup: primary }
  await store.reviewCounterMember(linked, owner, session)
  const review = () => store.reviewMemberDiscount({ basket: next, reviewRef: linked.reviewRef }, owner, session)
  const early = await review()
  const split = { ...bill, tender: { cash: 10000, upi: 5000, card: 300 } }
  await store.posBilling.check(split, operator, session)
  const [a, b] = await Promise.all([pay(split), pay(split)])
  expect(a).toEqual(b)
  expect(a.total).toBe(15300)
  expect(a.membership).toEqual({ maskedCard: 'NUARK-•••92P', wallet: 'family', rateBps: 1750,
    original: 18000, saving: 2700, lifetime: 1800, extra: 900 })
  expect(a.lines.map(row => row.discount)).toEqual([2100, 600])
  expect(JSON.stringify(a)).not.toMatch(/Oat milk|Simran|A7K92P|P4M8CX|quoteRef/)
  await expect(pay(bill)).rejects.toMatchObject({ statusCode: 409 })
  const ready = await reviewed(store, next, operator)
  const member = { reviewRef: linked.reviewRef, quoteRef: early.quoteRef }
  await expect(store.checkout({ ...ready, member }, operator, session)).rejects.toMatchObject({ statusCode: 409 })
  const current = await review()
  expect(current.remaining).toBe(19100)
  const second = await store.checkout({ ...ready, member: { ...member, quoteRef: current.quoteRef } }, operator, session)
  expect(second.membership?.wallet).toBe('primary')
  expect(await store.today()).toMatchObject({ count: 2, total: 30600 })
  for (let i = 0; i < 2; i++) {
    const walkIn = await reviewed(store, await reserve(store), operator)
    expect(await store.checkout(walkIn, operator)).toEqual(await store.checkout(walkIn, operator))
  }
  expect(await store.today()).toMatchObject({ count: 4, total: 66600 })
}, 90000)

test('D4 · a lost reply replays after restart without a new discount, reward or lease', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'discount-restart-'))
  let store = await openDiscounts(undefined, undefined, undefined, undefined, dir)
  onTestFinished(async () => { await store.close(); await rm(dir, { recursive: true, force: true }) })
  await mapCounter(store)
  await stockCoffee(store)
  await preparePracticeStock(store)
  const bill = await prepare(store)
  const paid = await store.checkout(bill, operator, session)
  await store.close()
  store = await openDiscounts(undefined, undefined, undefined, undefined, dir)
  expect(await store.checkout(bill, operator, randomUUID())).toEqual(paid)
  expect((await store.today()).count).toBe(1)
  const next = await identify(store)
  expect((await store.reviewMemberDiscount(next, owner, session)).remaining).toBe(19100)
}, 90000)

test('D4 · a held order honors only its own payment claim and current verification', async () => {
  let now = kitchenClock()
  const store = await openDiscounts(undefined, () => now)
  onTestFinished(store.close)
  await mapCounter(store)
  await stockCoffee(store)
  await preparePracticeStock(store)
  const { hold, basket } = kitchenOrder()
  await store.holds.hold(hold, operator)
  const input = await identify(store, { ...basket, holdRevision: 0 })
  const { quoteRef } = await store.reviewMemberDiscount(input, owner, session)
  const member = { reviewRef: input.reviewRef, quoteRef, holdRevision: 0 }
  const claimId = randomUUID()
  const ready = await reviewed(store, basket, operator)
  await store.holds.claim({ operationId: basket.operationId, claimId, reviewRef: ready.reviewRef }, operator)
  await expect(store.checkout({ ...basket, member }, operator, session)).rejects.toThrow()
  await store.posBilling.check({ ...ready, member, claimId }, operator, session)
  expect((await store.checkout({ ...ready, member, claimId }, operator, session)).total).toBe(19800)
  const stale = await prepare(store)
  now = new Date(now.getTime() + 300000)
  await expect(store.checkout(stale, operator, session)).rejects.toThrow()
  expect((await store.today()).count).toBe(1)
}, 90000)

test('D2 · returning to regular price after a scan and a new line ends the original check', async () => {
  const store = await openDiscounts()
  onTestFinished(store.close)
  await mapCounter(store)
  await stockCoffee(store)
  const initial = { ...order('coffee'), menuRevision: 0 }
  const { reviewRef } = await identify(store, { ...initial, items: [] })
  const basket = await reserve(store, initial)
  const end = { action: 'end', basket, reviewRef } as const
  expect(await store.reviewCounterMember(end, owner, session)).toEqual({ status: 'ended' })
  expect(await store.reviewCounterMember(end, owner, session)).toEqual({ status: 'ended' })
  await expect(store.reviewMemberDiscount({ basket, reviewRef }, owner, session)).rejects.toThrow()
  expect((await store.today()).count).toBe(0)
})
