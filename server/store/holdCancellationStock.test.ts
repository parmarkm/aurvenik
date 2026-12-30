import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'
import { kitchenClock, kitchenOrder, mapCounter, operator } from '../../tests/hold-cancellation-fixture'
import { withSessionCheck } from '../operator'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>

async function reservedLoaves() {
  const store = await openBakeryFixture(undefined, kitchenClock)
  onTestFinished(store.close)
  await mapCounter(store)
  const { number } = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), quantity: 2, days: 7,
    manufactured: '2026-12-13', menuRevision: 0, recipeRevision: 1,
  })
  await store.batches.complete(number, 2)
  await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 2 })
  await store.batches.receive(number, { operationId: randomUUID(), quantity: 2 })
  const { orderId, hold, cancel, amendment } = kitchenOrder('Pickup', 'bread')
  await store.stock.reserve({ command: randomUUID(), orderId, items: hold.items })
  await store.holds.hold(hold)
  await store.holds.amend(amendment, operator)
  const item = [{ productId: 'bread', quantity: 1 }]
  const other = { command: randomUUID(), orderId: randomUUID(), items: item }
  await store.stock.reserve(other)
  const contender = { command: randomUUID(), orderId: randomUUID(), items: item }
  return { store, orderId, command: cancel(1), contender }
}

async function snapshot(store: Store) {
  return {
    sales: await store.today(), books: await store.books.books(), inventory: await store.inventory.read(),
    batches: await store.batches.read(), close: await store.closing.view(false),
  }
}

async function verifyRelease(store: Store, before: Awaited<ReturnType<typeof snapshot>>) {
  const after = await snapshot(store)
  const { version, stock } = before.close.preview
  expect(stock).toMatchObject([{ reserved: 2 }])
  expect(after.close.preview.version).not.toBe(version)
  const preview = { ...before.close.preview, version: after.close.preview.version, stock: [{ ...stock[0], reserved: 1 }] }
  expect(after).toEqual({ ...before, close: { ...before.close, preview } })
}

test('OB-02B-05 release the last unit and change only the Night close reservation and preview version', async () => {
  const { store, orderId, command, contender } = await reservedLoaves()
  const { stock, holds } = store
  expect((await holds.reviewCancellation(orderId, operator)).reservedUnits).toBe(1)
  expect((await stock.read()).bread.outlet).toBe(0)
  await expect(stock.reserve(contender)).rejects.toThrow(/unreserved/)
  const before = await snapshot(store)
  const cancel = () => holds.cancelHeldOrder(command, operator)
  const [notice, duplicate] = await Promise.all([cancel(), cancel()])
  expect(duplicate).toEqual(notice)
  expect(await holds.readCancellation(String(notice.number), operator)).toEqual(notice)
  expect(await holds.readCancellation(command.operationId, operator)).toEqual(notice)
  expect((await stock.read()).bread.outlet).toBe(1)
  await verifyRelease(store, before)
  await stock.reserve(contender)
  expect((await stock.read()).bread.outlet).toBe(0)
  expect(await cancel()).toEqual(notice)
  expect((await stock.read()).bread.outlet).toBe(0)
  expect((await store.activity.read({ search: command.operationId })).events).toHaveLength(1)
})

test('OB-02B-04 session revoked before commit rolls back closure, ticket, stock, notice and audit', async () => {
  const { store, orderId, command } = await reservedLoaves()
  const { holds, stock, activity } = store
  const initial = await holds.list()
  const ticket = await holds.ticket(orderId)
  const ledger = await activity.read({ search: '' })
  const stockBefore = await stock.read()
  let checks = 0
  const result = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks === 1, () => { void holds.cancelHeldOrder(command, operator).then(resolve, reject) })
  })
  await expect(result).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(2)
  expect(await stock.read()).toEqual(stockBefore)
  expect(await holds.list()).toEqual(initial)
  expect(await holds.ticket(orderId)).toEqual(ticket)
  expect(await activity.read({ search: '' })).toEqual(ledger)
  await expect(holds.readCancellation(command.operationId, operator)).rejects.toMatchObject({ statusCode: 409 })
  await holds.cancelHeldOrder(command, operator)
  expect((await stock.read()).bread.outlet).toBe(1)
})
