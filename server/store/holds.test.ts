import { payReviewed, reviewed, stockCoffee, stockLatte } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { catalog } from '../../shared/catalog'
import type { Checkout } from '../../shared/contracts'
import { holdInputSchema, type HoldInput } from '../../shared/holds'
import { openStore } from './index'

const now = () => new Date('2026-12-12T10:15:00Z')
const conflict = { statusCode: 409 }

function order(label = 'Table 4'): HoldInput {
  return {
    operationId: randomUUID(), service: 'Dine in', label, menuRevision: 0,
    items: [{ productId: 'coffee', quantity: 2 }, { productId: 'latte', quantity: 1 }],
  }
}

function basket({ operationId, items, service, menuRevision }: HoldInput): Checkout {
  return { operationId, items, service, menuRevision }
}

async function scratchStore() {
  const store = await openStore(undefined, now)
  onTestFinished(() => store.close())
  return store
}

test.each([
  { label: '   ' }, { label: 'a'.repeat(41) }, { label: 'bad\nlabel' }, { label: '\u200d' },
  { items: [] }, { items: [{ productId: 'coffee', quantity: 0 }] }, { price: 500 },
  { menuRevision: undefined }, { menuRevision: -1 }, { operationId: 'bad' },
])('rejects invalid hold data %j', invalid => {
  expect(holdInputSchema.safeParse({ ...order(), ...invalid }).success).toBe(false)
})

test('concurrent retries keep one named basket, preserving the first result without recording sales', async () => {
  const { holds, today } = await scratchStore()
  const request = order('  Table    4 ')
  const [first, retry] = await Promise.all([holds.hold(request), holds.hold(request)])
  expect(retry).toEqual(first)
  expect(first).toEqual({ ...request, label: 'Table 4', createdAt: now().toISOString() })
  expect(await holds.hold({ ...request, items: request.items.toReversed() })).toEqual(first)
  for (const patch of [
    { label: 'Table 8' }, { service: 'Takeaway' }, { items: request.items.slice(1) }, { menuRevision: 1 },
  ] as const) {
    await expect(holds.hold({ ...request, ...patch })).rejects.toMatchObject(conflict)
  }
  expect(await holds.list()).toEqual([first])
  expect(await today()).toMatchObject({ count: 0, total: 0 })
})

test('labels are unique across active orders and become available after discard', async () => {
  const { holds } = await scratchStore()
  const sameName = [order('TABLE ４'), order('table 4')]
  const results = await Promise.allSettled(sameName.map(input => holds.hold(input)))
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(result => result.status === 'rejected')?.reason).toMatchObject(conflict)
  const [first] = await holds.list()
  const second = await holds.hold(order('Table 5'))
  expect(await holds.list()).toEqual([second, first])
  const { operationId } = first
  const both = await Promise.all([holds.discard(operationId), holds.discard(operationId)])
  expect(both).toEqual([{ operationId }, { operationId }])
  const replacement = await holds.hold(order())
  expect(await holds.list()).toEqual([replacement, second])
  await expect(holds.discard(randomUUID())).rejects.toMatchObject({ statusCode: 400 })
})

test('a stale, unknown or archived item cannot be held, and correcting the request keeps the ID', async () => {
  const { holds, menu } = await scratchStore()
  const request = order()
  await menu.save({ operationId: randomUUID(), revision: 0, product: { ...catalog[0], active: false } })
  await expect(holds.hold(request)).rejects.toMatchObject(conflict)
  const current = { ...request, menuRevision: 1 }
  await expect(holds.hold(current)).rejects.toMatchObject(conflict)
  const unknown = { ...current, items: [{ productId: 'unknown', quantity: 1 }] }
  await expect(holds.hold(unknown)).rejects.toMatchObject(conflict)
  expect(await holds.list()).toEqual([])
  const saved = await holds.hold({ ...current, items: request.items.slice(1) })
  expect(saved.operationId).toBe(request.operationId)
})

test('resumed checkout may change service and quantity, uses current prices and closes the hold once', async () => {
  const store = await scratchStore()
  await stockCoffee(store, 1)
  const request = order()
  const held = await store.holds.hold(request)
  const product = { ...catalog[0], active: true, price: 13025 }
  await store.menu.save({ revision: 0, operationId: randomUUID(), product })
  await expect(store.checkout(basket(request))).rejects.toMatchObject({ statusCode: 412 })
  expect(await store.holds.list()).toEqual([held])
  expect(await store.holds.hold(request)).toEqual(held)
  const edited = await reviewed(store, {
    operationId: request.operationId, menuRevision: 1, service: 'Takeaway',
    items: [{ productId: 'coffee', quantity: 1 }],
  })
  const [paid, retry] = await Promise.all([store.checkout(edited), store.checkout(edited)])
  expect(retry).toEqual(paid)
  expect(paid).toMatchObject({ service: 'Takeaway', total: 13025 })
  expect(await store.holds.list()).toEqual([])
  await expect(store.holds.hold(request)).rejects.toMatchObject(conflict)
  await expect(store.holds.discard(edited.operationId)).rejects.toMatchObject(conflict)
  await expect(store.checkout(basket(request))).rejects.toMatchObject(conflict)
  expect(await store.today()).toMatchObject({ count: 1, sales: [paid] })
})

test('an order already paid without a hold cannot be held later', async () => {
  const store = await scratchStore()
  await stockCoffee(store, 2)
  await stockLatte(store)
  const request = order()
  await payReviewed(store, basket(request))
  await expect(store.holds.hold(request)).rejects.toMatchObject(conflict)
  expect(await store.holds.list()).toEqual([])
})

test('restart preserves open holds and a discarded ID can never reopen or collect cash', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-holds-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const open = order()
  const discarded = order('Table 9')
  const store = await openStore(dir, now)
  try {
    await store.holds.hold(open)
    await store.holds.hold(discarded)
    await store.holds.discard(discarded.operationId)
  } finally {
    await store.close()
  }
  const reopened = await openStore(dir)
  try {
    const recovered = await reopened.holds.hold(open)
    expect(recovered.createdAt).toBe(now().toISOString())
    await expect(reopened.holds.hold(discarded)).rejects.toMatchObject(conflict)
    await expect(reopened.checkout(basket(discarded))).rejects.toMatchObject(conflict)
    expect(await reopened.holds.list()).toEqual([recovered])
    expect(await reopened.today()).toMatchObject({ count: 0 })
  } finally {
    await reopened.close()
  }
}, 30000)

test('a racing discard and payment cannot both succeed', async () => {
  const store = await scratchStore()
  await stockCoffee(store, 2)
  await stockLatte(store)
  const input = order()
  await store.holds.hold(input)
  const payment = await reviewed(store, basket(input))
  const [pay, discard] = await Promise.allSettled([
    store.checkout(payment), store.holds.discard(input.operationId),
  ])
  expect(pay.status).not.toBe(discard.status)
  const rejected = [pay, discard].find(result => result.status === 'rejected')
  expect(rejected?.reason).toMatchObject(conflict)
  expect(await store.holds.list()).toEqual([])
  expect((await store.today()).count).toBe(pay.status === 'fulfilled' ? 1 : 0)
})
