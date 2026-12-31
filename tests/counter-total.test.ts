import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { DiscountSource } from '../server/ports/discounts'
import { openStore } from '../server/store'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { cashier, order, practice } from './posSetup'
import { price, reference, testDiscount } from './total-fixture'

const actor = cashier.username
const stale = { statusCode: 409 }
const basket = (...products: string[]) => ({ ...order(...products), menuRevision: 0 })

test('OB-03A-01 · concurrent reads do not claim, reserve, post or consume a serial, even with active billing', async () => {
  const { store, read, approve, pay } = await practice()
  const input = basket('coffee', 'bread')
  const inspect = () => store.reviewCounterTotal(input, actor)
  expect(await inspect()).not.toHaveProperty('gst')
  await approve()
  const records = () => Promise.all([
    read(), store.today(), store.books.books(), store.inventory.read(), store.stock.read(), store.holds.list(),
  ])
  const before = await records()
  const [first, again] = await Promise.all([inspect(), inspect()])
  expect(first).toEqual(again)
  expect(first).toMatchObject({ version: 1, original: 18000, saving: 0, payable: 18000, gst: { eligibleNet: 0 } })
  expect(await store.reviewCounterTotal({ ...input, previousReview: first.reviewRef }, actor)).toEqual(first)
  expect(await records()).toEqual(before)
  const sale = await pay(input)
  expect(sale).toMatchObject({ number: 1, total: 18000, fiscal: { number: 'TI/2026/000001', tax: first.gst!.tax } })
  await expect(inspect()).rejects.toMatchObject(stale)
}, 90000)

test('OB-03A-02 · inclusive ₹1,050, one fictional 13% decision and an excluded ₹105 line', async () => {
  const { store, approve } = await practice(undefined, false, testDiscount)
  await price(store, 'coffee', 35000)
  await price(store, 'bread', 10500)
  await approve()
  const input = { ...basket('coffee'), menuRevision: 2, discountRef: reference }
  input.items[0].quantity = 3
  const single = await store.reviewCounterTotal(input, actor)
  expect(single).toMatchObject({ original: 105000, saving: 13650, payable: 91350, rateBps: 1300,
    gst: { eligibleNet: 87000, base: 87000, tax: { cgst: 2175, sgst: 2175 }, rounding: 0 } })
  const mixed = { ...input, items: [...input.items, { productId: 'bread', quantity: 1 }] }
  const review = await store.reviewCounterTotal(mixed, actor)
  expect(review).toMatchObject({ original: 115500, saving: 13650, payable: 101850,
    gst: { eligibleNet: 87000, base: 97000, tax: { cgst: 2425, sgst: 2425 } },
    lines: [{ eligible: true, saving: 13650 }, { eligible: false, original: 10500, saving: 0 }] })
  expect(JSON.stringify(review)).not.toMatch(/gstin|journal|supplierAddress|TI\/|proof|fixture-owner/)
  expect((await store.today()).count).toBe(0)
}, 90000)

test('OB-03A-02/04 · swap the source, round one multi-unit allocation and keep the same Billing caller', async () => {
  const both: DiscountSource = async query => ({ ...await testDiscount(query), productIds: ['coffee', 'bread'] })
  const { store, approve } = await practice(undefined, false, both)
  await price(store, 'coffee', 1001)
  await price(store, 'bread', 1003)
  await approve()
  const input = { ...basket('coffee', 'bread'), menuRevision: 2 }
  input.items[0].quantity = 3
  const result = await store.reviewCounterTotal(input, actor)
  expect(result).toMatchObject({ lines: [{ saving: 390 }, { saving: 131 }], saving: 521, payable: 3485 })
  const { base, tax, rounding } = result.gst!
  expect(base + tax.cgst + tax.sgst + rounding).toBe(result.payable)
}, 90000)

test('OB-03A-03 · grants are scoped to actor, menu, policy, basket and expiry, never tender authority', async () => {
  let pinned: Awaited<ReturnType<DiscountSource>>
  const { store, approve, owner, advance } = await practice(undefined, false, async query => pinned ??= await testDiscount(query))
  await approve()
  const input = { ...basket('coffee'), discountRef: reference }
  const check = () => store.reviewCounterTotal(input, actor)
  const initial = await check()
  await expect(store.reviewCounterTotal({ ...input, discountRef: randomUUID() }, actor)).rejects.toMatchObject(stale)
  await expect(store.reviewCounterTotal(input, owner.username)).rejects.toMatchObject(stale)
  await expect(store.reviewCounterTotal({ ...input, service: 'Dine in' }, actor)).rejects.toMatchObject(stale)
  await expect(store.reviewCounterTotal({ ...input, items: basket('bread').items }, actor)).rejects.toMatchObject(stale)
  await expect(store.reviewCounterTotal({ ...input, previousReview: '0'.repeat(64) }, actor)).rejects.toMatchObject(stale)
  const { operationId, service, items, menuRevision } = input
  await expect(store.checkout({ operationId, service, items, menuRevision, reviewRef: initial.reviewRef }, actor)).rejects.toThrow()
  await approve(null)
  await expect(check()).rejects.toMatchObject(stale)
  await approve()
  await expect(check()).rejects.toMatchObject(stale)
  pinned = undefined
  expect((await check()).reviewRef).not.toEqual(initial.reviewRef)
  advance(1)
  pinned = undefined
  await expect(check()).rejects.toMatchObject(stale)
  expect((await store.today()).count).toBe(0)
}, 90000)

test('OB-03A-03 · no decision source, changed menu and paused policy, expired coverage and mixed taxes', async () => {
  const { store, approve, advance } = await practice()
  await approve()
  const input = basket('coffee')
  const read = () => store.reviewCounterTotal(input, actor)
  const active = await read()
  await expect(store.reviewCounterTotal({ ...input, discountRef: reference }, actor)).rejects.toMatchObject(stale)
  await expect(store.reviewCounterTotal(basket('latte', 'coffee'), actor)).rejects.toThrow('Separate taxable')
  const exempt = await store.reviewCounterTotal(basket('latte'), actor)
  expect(exempt.lines[0].gst).toMatchObject({ treatment: 'exempt', gstBps: 0 })
  await approve(null)
  expect(await read()).not.toHaveProperty('gst')
  await expect(store.reviewCounterTotal({ ...input, previousReview: active.reviewRef }, actor)).rejects.toMatchObject(stale)
  await price(store, 'coffee', 15000)
  await expect(read()).rejects.toMatchObject({ statusCode: 412 })
  input.menuRevision++
  expect((await read()).payable).toBe(15000)
  await approve()
  advance(365)
  await expect(read()).rejects.toThrow('Owner')
}, 90000)

test('OB-03A-03 · current saved cart and exact held revision required, previous outlet denied', async () => {
  const store = await openStore(undefined, kitchenClock)
  onTestFinished(store.close)
  const { basket: draft, hold, amendment } = kitchenOrder()
  const held = { ...draft, holdRevision: 0 }
  await store.holds.hold(hold, operator)
  expect((await store.reviewCounterTotal(held, operator)).payable).toBe(24000)
  await expect(store.reviewCounterTotal(draft, operator)).rejects.toMatchObject(stale)
  await store.holds.amend(amendment, operator)
  await expect(store.reviewCounterTotal(held, operator)).rejects.toMatchObject(stale)
  const current = { ...held, holdRevision: 1, items: basket('coffee').items }
  expect((await store.reviewCounterTotal(current, operator)).payable).toBe(12000)
  await mapCounter(store)
  await expect(store.reviewCounterTotal(current, operator)).rejects.toMatchObject({ statusCode: 403 })
  const input = { ...basket('coffee'), cartCommand: randomUUID() }
  await store.stock.reserve({ command: input.cartCommand, items: input.items, service: input.service, orderId: input.operationId }, operator)
  expect((await store.reviewCounterTotal(input, operator)).payable).toBe(12000)
  for (const changes of [{ cartCommand: undefined }, { cartCommand: randomUUID() }, { items: basket('bread').items }]) {
    await expect(store.reviewCounterTotal({ ...input, ...changes }, operator)).rejects.toMatchObject(stale)
  }
}, 90000)
