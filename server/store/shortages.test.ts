import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'

let store: Awaited<ReturnType<typeof openBakeryFixture>>
let now: Date
let batch: number
const conflict = { statusCode: 409 }
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })
const damage = (quantity: number) => ({ ...move(quantity), reason: 'Torn bag', photo: 'sample evidence' })

function cart(quantity: number) {
  const items = [{ productId: 'bread', quantity }]
  return { orderId: randomUUID(), command: randomUUID(), items, scan: quantity === 1 ? batch : undefined }
}

function pay({ orderId, items }: ReturnType<typeof cart>) {
  return store.checkout({ operationId: orderId, items, service: 'Takeaway' })
}

beforeEach(async () => {
  now = new Date('2026-12-15T22:30:00+05:30')
  store = await openBakeryFixture(undefined, () => now)
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const plan = await store.batches.save({
    ...move(10), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-15', days: 7,
  })
  batch = plan.number
  await store.batches.complete(batch, 10)
  await store.batches.dispatch(batch, move(7))
  await store.batches.receive(batch, move(7))
  const sold = cart(5)
  await store.stock.reserve(sold)
  await pay(sold)
}, 30_000)

afterEach(async () => { await store.close() })

async function count(outlet = 1, bakery = 3) {
  const { preview, recount, record } = await store.closing.view(false)
  const { cash, day, version } = recount ?? preview
  const input = { id: randomUUID(), cash, day, version, counts: { [batch]: { bakery, outlet } } }
  return store.closing.submit(record ? { ...input, replaces: record.input.id } : input, 'cashier')
}

async function decision(outcome: 'missing' | 'found') {
  const [{ number }] = await store.shortages.list()
  const reason = outcome === 'missing' ? 'Second count confirms shortage' : 'Found on lower shelf'
  return { operationId: randomUUID(), number, decision: outcome, reason }
}

test('one unexplained outlet unit stays unavailable through sign-off, retry and the next shift', async () => {
  const original = await count()
  const { id, day } = original.input
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 3, outlet: 1 })
  expect((await store.dashboard.read(true)).batches).toMatchObject([{ number: batch, availableBakery: 3, availableOutlet: 1, waste: 0 }])
  await expect(store.stock.reserve(cart(2))).rejects.toThrow()
  expect(await store.closing.submit(original.input, 'cashier')).toEqual(original)
  const signed = await store.closing.sign(day, 'owner', id)
  now = new Date('2026-12-16T08:00:00+05:30')
  await expect(store.stock.reserve(cart(2))).rejects.toThrow()
  await count()
  expect(await store.shortages.list()).toMatchObject([{
    day, submissionId: id, batch, location: 'outlet', quantity: 1, expected: 2,
    counted: 1, status: 'pending', reportedBy: 'cashier',
  }])
  expect((await store.stock.read()).bread.outlet).toBe(1)
  const found = await decision('found')
  await store.shortages.decide(found, 'owner')
  expect((await store.stock.read()).bread.outlet).toBe(2)
  expect(await store.closing.saved(day)).toEqual(signed)
  expect((await store.stock.reserve(cart(2))).allocation).toMatchObject([{ batch, quantity: 2 }])
})

test('confirmed missing stock changes the balance once and preserves the original count separately from waste', async () => {
  const original = await count()
  const input = await decision('missing')
  await expect(store.shortages.decide(input, 'local-demo')).rejects.toMatchObject({ statusCode: 403 })
  await expect(store.shortages.decide({ ...input, reason: ' ' }, 'owner')).rejects.toMatchObject({ statusCode: 400 })
  const decide = () => store.shortages.decide(input, 'owner')
  const [saved, retry] = await Promise.all([decide(), decide()])
  expect(retry).toEqual(saved)
  expect(saved).toMatchObject({ status: 'missing', decidedBy: 'owner', reason: input.reason })
  await expect(store.shortages.decide(input, 'executive-chef')).rejects.toMatchObject(conflict)
  await expect(store.shortages.decide({ ...input, reason: 'Different reason' }, 'owner')).rejects.toMatchObject(conflict)
  await expect(store.shortages.decide(await decision('found'), 'owner')).rejects.toMatchObject(conflict)
  now = new Date('2026-12-16T08:00:00+05:30')
  expect(await decide()).toEqual(saved)
  expect(await store.closing.saved(original.input.day)).toEqual(original)
  const { preview } = await store.closing.view(false)
  expect(preview.stock).toMatchObject([{ batch, bakery: 3, outlet: 1, sold: 5, waste: 0, pendingWaste: 0 }])
  expect((await store.stock.read()).bread.outlet).toBe(1)
  await count()
  expect(await store.shortages.list()).toEqual([saved])
})

test('a shortage never cancels an earlier promise or lets a cashier charge for missing units', async () => {
  const first = cart(2)
  const reserved = await store.stock.reserve(first)
  await count()
  expect(await store.shortages.list()).toMatchObject([{ status: 'pending', conflict: 1 }])
  await expect(pay(first)).rejects.toThrow()
  expect((await store.today()).count).toBe(1)
  await expect(store.shortages.decide(await decision('missing'), 'owner')).rejects.toMatchObject(conflict)
  await expect(store.stock.reserve(cart(1))).rejects.toThrow()
  expect(await store.stock.reserve(first)).toEqual(reserved)
  await store.shortages.decide(await decision('found'), 'owner')
  await expect(store.stock.reserve(cart(1))).rejects.toThrow()
  expect((await pay(first)).batches).toEqual(reserved.allocation)
})

test('explicit release can resolve a reservation conflict without freeing the missing unit', async () => {
  const first = cart(2)
  await store.stock.reserve(first)
  await count()
  const input = await decision('missing')
  await expect(store.shortages.decide(input, 'owner')).rejects.toMatchObject(conflict)
  await store.stock.reserve({ orderId: first.orderId, command: randomUUID(), previous: first.command, items: [] })
  expect((await store.stock.read()).bread.outlet).toBe(1)
  await store.shortages.decide(input, 'owner')
  expect((await store.stock.read()).bread.outlet).toBe(1)
})

test('a late sale consumes the one covered reservation and its recount leaves the shortage held once', async () => {
  const first = cart(1)
  await store.stock.reserve(first)
  await count()
  await expect(store.stock.reserve(cart(1))).rejects.toThrow()
  await pay(first)
  await count(0)
  expect(await store.shortages.list()).toHaveLength(1)
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await store.shortages.decide(await decision('found'), 'owner')
  expect((await store.stock.read()).bread.outlet).toBe(1)
})

test('bakery holds reduce dispatch, replenishment and waste limits without touching the outlet', async () => {
  await count(2, 2)
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 2, outlet: 2 })
  await expect(store.batches.dispatch(batch, move(3))).rejects.toMatchObject(conflict)
  await expect(store.replenishments.request(batch, move(3))).rejects.toMatchObject(conflict)
  await expect(store.waste.report(batch, 'bakery', damage(3), 'chef')).rejects.toMatchObject(conflict)
  await store.batches.dispatch(batch, move(2))
  await store.batches.receive(batch, move(2))
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 0, outlet: 4 })
})

test('a pending waste report cannot be written off twice as confirmed missing stock', async () => {
  const report = await store.waste.report(batch, 'outlet', damage(1), 'cashier')
  await count(0)
  await expect(store.shortages.decide(await decision('missing'), 'owner')).rejects.toMatchObject(conflict)
  await store.waste.decide(batch, report.operationId, 'rejected', 'owner')
  await store.shortages.decide(await decision('missing'), 'owner')
  expect((await store.stock.read()).bread.outlet).toBe(0)
})

test('locating a missing loaf after expiry does not make it sellable', async () => {
  await count()
  await expect(store.waste.report(batch, 'outlet', damage(2), 'cashier')).rejects.toMatchObject(conflict)
  now = new Date('2026-12-23T08:00:00+05:30')
  await store.shortages.decide(await decision('found'), 'owner')
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await expect(store.stock.reserve(cart(1))).rejects.toThrow()
})
