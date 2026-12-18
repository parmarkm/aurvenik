import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { RecoverCart } from '../../shared/carts'
import { openStore } from './index'

const cashier = { username: 'sam', admin: false }
const admin = { username: 'owner', admin: true }
const coffee = { productId: 'coffee', quantity: 2 }
const bread = { productId: 'bread', quantity: 1 }
const service = 'Takeaway' as const
const conflict = { statusCode: 409, message: expect.stringMatching(/^This cart/) }
const clock = () => new Date('2026-12-18T09:00:00Z')
type Store = Awaited<ReturnType<typeof openStore>>
type Cart = { orderId: string; command: string; items: typeof coffee[] }

function request(items = [coffee]) {
  return { orderId: randomUUID(), command: randomUUID(), service, items }
}

function recover(cart: Pick<Cart, 'orderId' | 'command'>): RecoverCart {
  return { orderId: cart.orderId, previous: cart.command, command: randomUUID() }
}

function payment(cart: Cart) {
  return { operationId: cart.orderId, items: cart.items, cartCommand: cart.command, menuRevision: 0, service }
}

async function setup(time = clock) {
  const store = await openStore(undefined, time)
  onTestFinished(() => store.close())
  return store
}

async function loaf(store: Store) {
  const movement = () => ({ operationId: randomUUID(), quantity: 1 })
  const batch = await store.batches.save({
    ...movement(), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-18', days: 1,
  })
  await store.batches.complete(batch.number, 1)
  await store.batches.dispatch(batch.number, movement())
  await store.batches.receive(batch.number, movement())
  const cart = { ...request([bread, coffee]), scan: batch.number }
  const { allocation } = await store.stock.reserve(cart, cashier.username)
  return { cart, allocation }
}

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
  const cash = () => store.checkout(payment(active), cashier.username)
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
  const claim = { operationId: active.orderId, claimId: randomUUID() }
  await store.holds.claim(claim)
  const resumed = { ...claim, service, items: active.items, menuRevision: 0 }
  await expect(store.checkout(resumed, admin.username)).resolves.toMatchObject({ total: 30000 })
}, 30_000)

test('admin cancellation and a racing payment are mutually exclusive and replayable', async () => {
  const store = await setup()
  const { cart } = await loaf(store)
  const input = { ...recover(cart), reason: 'Customer left without ordering' }
  const release = () => store.carts.release(input, admin)
  const pay = () => store.checkout(payment(cart), cashier.username)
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
  await expect(store.checkout(payment(current), cashier.username)).rejects.toThrow('expired')
  const release = { ...recover(current), reason: 'Order cancelled' }
  await store.carts.release(release, admin)
  expect((await store.stock.read()).bread.outlet).toBe(0)
  expect((await store.closing.view(false)).preview.stock[0]).toMatchObject({ outlet: 1, reserved: 0 })
}, 30_000)
