import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { openStore } from './index'

const day = '2026-12-13'
const defaultItems = [{ productId: 'bread', quantity: 1 }]
type Store = Awaited<ReturnType<typeof openStore>>

async function stockBatch(store: Store, received: number) {
  const batch = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), quantity: 10, days: 7, manufactured: day,
    menuRevision: 0, recipeRevision: 1,
  })
  await store.batches.complete(batch.number, 10)
  await store.batches.dispatch(batch.number, { operationId: randomUUID(), quantity: received })
  await store.batches.receive(batch.number, { operationId: randomUUID(), quantity: received })
  return batch.number
}

function request(orderId: string = randomUUID(), items = defaultItems, previous?: string) {
  return { orderId, command: randomUUID(), previous, items }
}

test('two cashiers compete, clearing releases the unit and checkout deducts it once', async () => {
  const store = await openStore(undefined, () => new Date(day + 'T09:00:00Z'))
  try {
    const batch = await stockBatch(store, 1)
    const contenders = [request(), request()]
    const outcomes = await Promise.allSettled(contenders.map(item => store.stock.reserve(item)))
    expect(outcomes.map(item => item.status).sort()).toEqual(['fulfilled', 'rejected'])
    const first = contenders[outcomes.findIndex(item => item.status === 'fulfilled')]
    await expect(store.stock.reserve(first)).resolves.toMatchObject({ command: first.command })
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 9, outlet: 0 })
    await store.stock.reserve(request(first.orderId, [], first.command))
    await expect(store.stock.reserve(first)).rejects.toThrow('reservation changed')
    const next = request()
    await store.stock.reserve(next)
    const checkout = { operationId: next.orderId, items: next.items, service: 'Takeaway' as const }
    const sales = await Promise.all([store.checkout(checkout), store.checkout(checkout)])
    expect(sales[0]).toEqual(sales[1])
    expect(sales[0].batches).toEqual([{ batch, productId: 'bread', quantity: 1 }])
    expect((await store.today()).count).toBe(1)
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 9, outlet: 0 })
  } finally { await store.close() }
}, 30000)

test('held tracked stock stays reserved until discard and cannot be drawn from a different scanned batch', async () => {
  const store = await openStore(undefined, () => new Date(day + 'T09:00:00Z'))
  try {
    const batch = await stockBatch(store, 1)
    await stockBatch(store, 2)
    const start = { ...request(), scan: batch }
    await store.stock.reserve(start)
    await expect(store.stock.reserve({
      ...request(start.orderId, [{ productId: 'bread', quantity: 2 }], start.command), scan: batch,
    })).rejects.toThrow('this scan')
    await store.holds.hold({ operationId: start.orderId, menuRevision: 0, label: 'Pickup', service: 'Takeaway', items: start.items })
    await expect(store.stock.reserve(request(start.orderId, [], start.command))).rejects.toThrow('already held')
    expect((await store.stock.read()).bread.outlet).toBe(2)
    await store.holds.discard(start.orderId)
    expect((await store.stock.read()).bread.outlet).toBe(3)
    await expect(store.checkout({ operationId: randomUUID(), service: 'Takeaway', items: defaultItems }))
      .rejects.toThrow('Reserve outlet stock')
  } finally { await store.close() }
}, 30000)

test('expiry blocks new scans and a previously reserved checkout without discarding physical stock', async () => {
  let now = new Date(day + 'T09:00:00Z')
  const store = await openStore(undefined, () => now)
  try {
    const batch = await stockBatch(store, 7)
    now = new Date('2026-12-20T18:29:00Z') // 23:59 IST on the expiry date
    const cart = { ...request(), scan: batch }
    await store.stock.reserve(cart)
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 3, outlet: 6 })
    now = new Date('2026-12-20T18:30:00Z') // midnight IST
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 0, outlet: 0 })
    await expect(store.stock.reserve({ ...request(), scan: batch })).rejects.toThrow('no available outlet units')
    await expect(store.checkout({ operationId: cart.orderId, service: 'Takeaway', items: cart.items }))
      .rejects.toThrow('expired')
    expect((await store.today()).count).toBe(0)
    expect((await store.closing.view(false)).preview.stock).toMatchObject([{ batch, bakery: 3, outlet: 7, sold: 0 }])
  } finally { await store.close() }
}, 30000)
