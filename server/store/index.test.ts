import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { Checkout } from '../../shared/contracts'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>

function order(): Checkout {
  return {
    operationId: randomUUID(),
    service: 'Takeaway',
    items: [{ productId: 'coffee', quantity: 1 }, { productId: 'bread', quantity: 1 }],
  }
}

async function withStore<T>(work: (store: Store) => Promise<T>, ...options: Parameters<typeof openStore>) {
  const store = await openStore(...options)
  try {
    return await work(store)
  } finally {
    await store.close()
  }
}

test('a lost reply replays the same ₹180 receipt after restart, then a new order brings sales to ₹360', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-store-'))
  const fixedTime = () => new Date('2026-12-12T10:00:00Z')
  const first = order()
  try {
    const saved = await withStore((store) => store.checkout(first), dir, fixedTime)
    expect(saved.total).toBe(18000)
    expect(saved.lines).toMatchObject([
      { name: 'Cappuccino', price: 12000 },
      { name: 'Sourdough Loaf', price: 6000 },
    ])
    await withStore(async (store) => {
      expect(await store.checkout(first)).toEqual(saved)
      expect(await store.today()).toMatchObject({ count: 1, total: 18000, sales: [saved] })
      const second = await store.checkout(order())
      expect(second.number).toBeGreaterThan(saved.number)
      expect(await store.today()).toMatchObject({ count: 2, total: 36000, sales: [second, saved] })
    }, dir, fixedTime)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 30000)

test('concurrent submissions with one ID return one sale and reject a changed payload', async () => {
  await withStore(async (store) => {
    const input = order()
    const [first, retry] = await Promise.all([store.checkout(input), store.checkout(input)])
    expect(retry).toEqual(first)
    expect(await store.checkout({ ...input, items: input.items.toReversed() })).toEqual(first)
    const serviceChange = { ...input, service: 'Dine in' as const }
    const quantityChange = { ...input, items: input.items.map(item => ({ ...item, quantity: 2 })) }
    await expect(store.checkout(serviceChange)).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.checkout(quantityChange)).rejects.toMatchObject({ statusCode: 409 })
    expect(await store.today()).toMatchObject({ count: 1, total: 18000, sales: [first] })
  })
}, 15000)

test('an unknown item fails the whole sale and leaves the ID available for a corrected cart', async () => {
  await withStore(async (store) => {
    const input = order()
    const items = [...input.items, { productId: 'missing', quantity: 1 }]
    await expect(store.checkout({ ...input, items })).rejects.toMatchObject({ statusCode: 400 })
    expect(await store.today()).toMatchObject({ count: 0, total: 0, sales: [] })
    expect(await store.checkout({ ...input, items: [{ productId: 'coffee', quantity: 2 }] }))
      .toMatchObject({ total: 24000 })
  })
}, 15000)

test('midnight in India starts a new day and retrying yesterday’s checkout does not move it', async () => {
  let now = new Date('2026-12-12T18:29:59.999Z')
  await withStore(async (store) => {
    const first = order()
    const sale = await store.checkout(first)
    expect(await store.today()).toMatchObject({ day: '2026-12-12', count: 1 })
    now = new Date('2026-12-12T18:30:00Z')
    expect(await store.checkout(first)).toEqual(sale)
    expect(await store.today()).toEqual({ day: '2026-12-13', total: 0, count: 0, sales: [] })
    const saleToday = await store.checkout(order())
    expect(await store.today()).toEqual({ day: '2026-12-13', total: 18000, count: 1, sales: [saleToday] })
  }, undefined, () => now)
}, 15000)
