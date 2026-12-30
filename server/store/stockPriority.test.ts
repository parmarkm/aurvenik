import { payReviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { RecoverableCart } from '../../shared/carts'
import { openBakeryFixture } from '../../tests/bakery-store'
import { reserveClaims, stockPriority } from './stockPriority'

const productId = 'bread'
const pick = (quantity: number) => [{ batch: 1, productId, quantity }]
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })

function cart(quantity: number) {
  return { orderId: randomUUID(), command: randomUUID(), items: [{ productId, quantity }] }
}

function legacyOrder(quantity: number) {
  const change = cart(quantity)
  return { change, state: 'open' as const, orderId: change.orderId, allocation: pick(quantity) }
}

test('a shortage cannot assign priority between two pre-upgrade carts', () => {
  const a = legacyOrder(1)
  const b = legacyOrder(1)
  const queue = stockPriority([a, b])
  expect(queue.outlet(1, 1, a.orderId)).toBe(0)
  expect(queue.outlet(1, 1, b.orderId)).toBe(0)
  expect(queue.outlet(1, 2, a.orderId)).toBe(1)
  expect(queue.outlet(1, 2, b.orderId)).toBe(1)
  expect(queue.outlet(1, 2)).toBe(0)
})

function claimed(position: number) {
  const order = legacyOrder(1)
  const claims = reserveClaims(undefined, order.allocation, position)
  return { ...order, change: { ...order.change, claims } }
}

test('added picks queue behind the other cart and reductions retain the earliest claim', () => {
  const a = claimed(1)
  const b = claimed(2)
  const claims = reserveClaims(a, pick(2), 3)
  const edited = { ...a, allocation: pick(2), change: { ...a.change, claims } }
  const queue = stockPriority([b, edited])
  expect(queue.outlet(1, 2, a.orderId)).toBe(1)
  expect(queue.outlet(1, 2, b.orderId)).toBe(1)
  expect(queue.outlet(1, 3, a.orderId)).toBe(2)
  expect(reserveClaims(edited, pick(1), queue.next)).toEqual(a.change.claims)
})

type Store = Awaited<ReturnType<typeof openBakeryFixture>>

async function setup(store: Store) {
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const { number } = await store.batches.save({
    ...move(2), productId, menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-15', days: 7,
  })
  await store.batches.complete(number, 2)
  await store.batches.dispatch(number, move(2))
  await store.batches.receive(number, move(2))
  return number
}

async function countOne(store: Store, batch: number) {
  const { preview: { cash, day, version } } = await store.closing.view(false)
  const counts = { [batch]: { bakery: 0, outlet: 1 } }
  await store.closing.submit({ id: randomUUID(), day, cash, version, counts }, 'cashier')
}

test('the first cart keeps its covered pick after an edit and the later cart waits for recovery', async () => {
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-15T22:30:00+05:30'))
  const pay = ({ orderId, items }: ReturnType<typeof cart>) =>
    store.checkout({ operationId: orderId, items, service: 'Takeaway' })
  try {
    const batch = await setup(store)
    const a = { ...cart(1), scan: batch }
    const b = cart(1)
    await store.stock.reserve(a)
    const second = await store.stock.reserve(b)
    const items = [...a.items, { productId: 'coffee', quantity: 1 }]
    const edit = { ...a, items, scan: undefined, previous: a.command, command: randomUUID() }
    await store.stock.reserve(edit)
    await countOne(store, batch)
    await expect(pay(b)).rejects.toThrow('stock shortage')
    await expect(store.stock.reserve(cart(1))).rejects.toThrow()
    await stockCoffee(store, 1)
    const ready = { operationId: edit.orderId, items: edit.items, service: 'Takeaway' as const }
    await expect(payReviewed(store, ready)).resolves.toMatchObject({ batches: pick(1) })
    expect(await store.stock.reserve(b)).toEqual(second)
    await expect(pay(b)).rejects.toThrow('stock shortage')
    const [{ number }] = await store.shortages.list()
    await store.shortages.decide({ number, operationId: randomUUID(), decision: 'found', reason: 'Located' }, 'owner')
    await expect(pay(b)).resolves.toMatchObject({ batches: pick(1) })
    expect((await store.today()).count).toBe(2)
  } finally { await store.close() }
}, 30_000)

test('Charge checks shortages on the original queue after another operator recovers the first cart', async () => {
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-15T22:30:00+05:30'))
  const service = 'Takeaway' as const
  const claim = ({ orderId, command, items }: Pick<RecoverableCart, 'orderId' | 'command' | 'items'>, actor: string) =>
    store.carts.claim({ operationId: orderId, items, service, cartCommand: command, menuRevision: 0, claimId: randomUUID() }, actor)
  try {
    const batch = await setup(store)
    const first = { ...cart(1), service }
    const second = { ...cart(1), service }
    await store.stock.reserve(first, 'cashier')
    await store.stock.reserve(second, 'cashier')
    await countOne(store, batch)
    const recovered = await store.carts.recover({
      orderId: first.orderId, previous: first.command, command: randomUUID(),
    }, { username: 'owner', admin: true })
    await expect(claim(second, 'cashier')).rejects.toThrow('stock shortage')
    await expect(claim(recovered, 'owner')).resolves.toMatchObject({ seconds: 120 })
    expect((await store.today()).count).toBe(0)
  } finally { await store.close() }
}, 30_000)
