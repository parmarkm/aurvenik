import { reviewed } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import {
  admin, bread, cashier, clock, coffee, conflict, loaf, payment, recover, request, service, setup, type Cart, type Store,
} from '../../tests/cart-fixture'
import { openStore } from './index'

test('recovery preserves the last piece, rejects a stale tab and keeps the original receipt on retry', async () => {
  const store = await setup()
  const { cart, allocation } = await loaf(store)
  const claim = recover(cart)
  const take = () => store.carts.recover(claim, cashier)
  const [active, again] = await Promise.all([take(), take()])
  expect(active).toEqual(again)
  expect(active).toMatchObject({ allocation, command: claim.command, service, owner: cashier.username, updatedAt: clock().toISOString() })
  await expect(store.carts.recover(recover(cart), cashier)).rejects.toMatchObject(conflict)
  await expect(store.stock.reserve({ ...recover(cart), service, items: [] }, cashier.username)).rejects.toMatchObject(conflict)
  await expect(store.stock.reserve(request([bread]), admin.username)).rejects.toThrow('unreserved')
  await expect(store.holds.hold({ ...payment(cart), label: 'Pickup' }, cashier.username)).rejects.toMatchObject(conflict)
  await expect(store.checkout(payment(cart), cashier.username)).rejects.toMatchObject(conflict)
  await expect(store.checkout({ ...payment(active), cartCommand: undefined }, cashier.username)).rejects.toMatchObject(conflict)
  await expect(store.checkout({ ...payment(active), items: [bread] }, cashier.username)).rejects.toMatchObject(conflict)
  const sale = await reviewed(store, payment(active), cashier.username)
  const cash = () => store.checkout(sale, cashier.username)
  const [receipt, replay] = await Promise.all([cash(), cash()])
  expect(replay).toEqual(receipt)
  expect(receipt).toMatchObject({ batches: allocation, total: 30000 })
  expect(await store.carts.list(admin)).toEqual([])
  expect(await take()).toEqual(active)
  expect(await store.today()).toMatchObject({ count: 1, total: 30000 })
}, 30_000)

test('held carts leave recovery and require the normal hold claim for payment', async () => {
  const store = await setup()
  const { cart } = await loaf(store)
  const active = await store.carts.recover(recover(cart), cashier)
  const order = { ...payment(active), label: 'Pickup' }
  const held = await store.holds.hold(order, cashier.username)
  expect(await store.holds.hold(order, cashier.username)).toEqual(held)
  expect(await store.carts.list(admin)).toEqual([])
  await expect(store.carts.release({ ...recover(active), reason: 'closed' }, admin)).rejects.toMatchObject(conflict)
  await expect(store.carts.recover(recover(active), admin)).rejects.toMatchObject(conflict)
  await expect(store.checkout(payment(active), cashier.username)).rejects.toMatchObject(conflict)
  const { reviewRef } = await reviewed(store, { operationId: active.orderId, service, items: active.items }, admin.username)
  const claim = { operationId: active.orderId, claimId: randomUUID(), reviewRef }
  await store.holds.claim(claim, admin.username)
  const resumed = { ...claim, service, items: active.items, menuRevision: 0 }
  await expect(store.checkout(resumed, admin.username)).resolves.toMatchObject({ total: 30000 })
}, 30_000)

test('admin cancellation and a racing payment are mutually exclusive and replayable', async () => {
  const store = await setup()
  const { cart } = await loaf(store)
  const input = { ...recover(cart), reason: 'Customer left without ordering' }
  const release = () => store.carts.release(input, admin)
  const sale = await reviewed(store, payment(cart), cashier.username)
  const pay = () => store.checkout(sale, cashier.username)
  const [cancelled, sold] = await Promise.allSettled([release(), pay()])
  expect(cancelled.status).not.toBe(sold.status)
  expect((await store.stock.read()).bread.outlet).toBe(cancelled.status === 'fulfilled' ? 1 : 0)
  if (cancelled.status === 'fulfilled') {
    expect(await release()).toEqual(cancelled.value)
    await expect(pay()).rejects.toMatchObject(conflict)
    await expect(store.carts.release({ ...input, reason: 'Different' }, admin)).rejects.toMatchObject(conflict)
    await expect(store.stock.reserve({ ...recover(cart), service, items: [coffee] }, cashier.username)).rejects.toMatchObject(conflict)
  } else {
    await expect(release()).rejects.toMatchObject(conflict)
    expect((await pay()).total).toBe(30000)
  }
  expect(await store.carts.list(admin)).toEqual([])
}, 30_000)

test('restart retains the recorded action and no timeout releases a reservation or bypasses expiry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-cart-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const previous = await openStore(dir, clock)
  const { cart } = await loaf(previous)
  const action = recover(cart)
  const recovered = await previous.carts.recover(action, cashier)
  await previous.close()
  const store = await openStore(dir, () => new Date('2027-02-01T02:00:00Z'))
  onTestFinished(() => store.close())
  expect(await store.carts.list(cashier)).toEqual([recovered])
  expect(await store.carts.recover(action, cashier)).toEqual(recovered)
  const current = await store.carts.recover(recover(recovered), cashier)
  await expect(store.carts.claim({ ...payment(current), claimId: randomUUID() }, cashier.username)).rejects.toThrow('expired')
  await expect(store.checkout(payment(current), cashier.username)).rejects.toThrow('expired')
  const release = { ...recover(current), reason: 'Order cancelled' }
  await store.carts.release(release, admin)
  expect((await store.stock.read()).bread.outlet).toBe(0)
  expect((await store.closing.view(false)).preview.stock[0]).toMatchObject({ outlet: 1, reserved: 0 })
}, 30_000)

const busy = { statusCode: 409 }
type Claim = ReturnType<typeof payment> & { claimId: string; reviewRef?: string }

async function verifiesClaim(store: Store, claim: Claim, actor: string) {
  await expect(store.carts.claim(claim, admin.username)).rejects.toMatchObject(conflict)
  await expect(store.carts.claim({ ...claim, items: [coffee] }, actor)).rejects.toMatchObject(conflict)
  await expect(store.carts.claim({ ...claim, menuRevision: 7 }, actor)).rejects.toMatchObject({ statusCode: 412 })
}

async function blocksCompetingChanges(store: Store, cart: Cart, claim: Claim, actor: string) {
  const order = payment(cart)
  await expect(store.carts.unclaim(claim, admin.username)).rejects.toMatchObject(conflict)
  await expect(store.carts.unclaim({ ...claim, claimId: randomUUID() }, actor)).rejects.toMatchObject(conflict)
  await expect(store.stock.reserve({ ...recover(cart), items: [], service }, actor)).rejects.toMatchObject(busy)
  await expect(store.carts.recover(recover(cart), admin)).rejects.toMatchObject(busy)
  await expect(store.carts.release({ ...recover(cart), reason: 'Customer left' }, admin)).rejects.toMatchObject(busy)
  await expect(store.holds.hold({ ...order, label: 'Pickup' }, actor)).rejects.toMatchObject(busy)
  await expect(store.checkout({ ...order, reviewRef: claim.reviewRef }, actor)).rejects.toMatchObject(busy)
  await expect(store.checkout(claim, admin.username)).rejects.toMatchObject(conflict)
  await expect(store.checkout({ ...claim, cartCommand: undefined }, actor)).rejects.toMatchObject(busy)
  expect(await store.carts.unclaim(claim, actor)).toEqual({ released: true })
  expect(await store.carts.unclaim(claim, actor)).toEqual({ released: true })
  await expect(store.carts.claim(claim, actor)).rejects.toMatchObject(busy)
  await expect(store.checkout(claim, actor)).rejects.toMatchObject(busy)
}

test('cash review checks the current cart and excludes edits, holds, takeover and competing payments', async () => {
  let time = clock().getTime()
  const store = await setup(() => new Date(time))
  const { cart } = await loaf(store)
  const actor = cashier.username
  const claim = await reviewed(store, { ...payment(cart), claimId: randomUUID() }, actor)
  await verifiesClaim(store, claim, actor)
  expect(await store.carts.claim(claim, actor)).toEqual({ seconds: 120 })
  time += 5000
  expect(await store.carts.claim(claim, actor)).toEqual({ seconds: 115 })
  await expect(store.carts.claim({ ...claim, claimId: randomUUID() }, actor)).rejects.toMatchObject(busy)
  await blocksCompetingChanges(store, cart, claim, actor)
  const next = { ...claim, claimId: randomUUID() }
  await store.carts.claim(next, actor)
  const receipt = await store.checkout(next, actor)
  expect(await store.checkout(next, actor)).toEqual(receipt)
  expect((await store.today()).count).toBe(1)
  const events = (await store.activity.read({ search: cart.orderId })).events.map(event => event.action)
  expect(events).toEqual(['Materials used', 'Cash sale', 'Payment claimed', 'Payment claim released', 'Payment claimed', 'Cart opened'])
}, 30_000)

test('an abandoned payment claim expires without releasing any stock or allowing late cash', async () => {
  let time = clock().getTime()
  const store = await setup(() => new Date(time))
  const { cart, allocation } = await loaf(store)
  const claim = await reviewed(store, { ...payment(cart), claimId: randomUUID() }, cashier.username)
  await store.carts.claim(claim, cashier.username)
  time += 120_000
  await expect(store.checkout(claim, cashier.username)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.carts.claim(claim, cashier.username)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.stock.reserve(request([bread]), admin.username)).rejects.toThrow('unreserved')
  const recovered = await store.carts.recover(recover(cart), admin)
  expect(recovered.allocation).toEqual(allocation)
  await expect(store.checkout(claim, cashier.username)).rejects.toMatchObject(conflict)
  expect((await store.today()).count).toBe(0)
}, 30_000)
