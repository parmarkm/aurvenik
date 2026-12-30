import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'
import { withSessionCheck } from '../operator'

const clock = () => new Date('2026-12-13T09:00:00Z')
const actor = 'fixture-owner'

async function reservedBread() {
  const store = await openBakeryFixture(undefined, clock)
  onTestFinished(store.close)
  const operationId = randomUUID()
  const items = [{ productId: 'bread', quantity: 2 }]
  const hold = { operationId, menuRevision: 0, service: 'Takeaway' as const, items, label: 'Bread pickup' }
  const edit = (quantity = 1, expectedRevision = 0) => ({
    operationId: randomUUID(), orderId: operationId, productId: 'bread', quantity, expectedRevision,
  })
  const { number } = await store.batches.save({ productId: 'bread', operationId: randomUUID(), quantity: 4,
    days: 7, manufactured: '2026-12-13', menuRevision: 0, recipeRevision: 1 })
  await store.batches.complete(number, 4)
  await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 4 })
  await store.batches.receive(number, { operationId: randomUUID(), quantity: 4 })
  const reserve = (orderId: string) => store.stock.reserve({ command: randomUUID(), orderId, items: hold.items })
  await reserve(operationId)
  await store.holds.hold(hold)
  return { store, operationId, edit, reserve }
}

test('OB-02A-03/04 release and reserve the delta only, roll back unavailable increases and reprint without posting', async () => {
  const { store, operationId, edit, reserve } = await reservedBread()
  const books = await store.books.books()
  const inventory = await store.inventory.read()
  const command = edit()
  await store.holds.amend(command, actor)
  await reserve(randomUUID())
  expect((await store.stock.read()).bread.outlet).toBe(1)
  await expect(store.holds.amend(edit(3, 1), actor)).rejects.toThrow(/unreserved/)
  const slip = await store.holds.ticket(operationId)
  expect(slip.amendments).toHaveLength(1)
  await store.holds.amend(command, actor)
  expect(await store.holds.ticket(operationId)).toEqual(slip)
  expect((await store.stock.read()).bread.outlet).toBe(1)
  await store.holds.amend(edit(2, 1), actor)
  expect((await store.stock.read()).bread.outlet).toBe(0)
  expect((await store.activity.read({ search: 'Kitchen amendment' })).events).toHaveLength(2)
  expect(await store.books.books()).toEqual(books)
  expect(await store.inventory.read()).toEqual(inventory)
  expect((await store.today()).count).toBe(0)
  await store.holds.discard(operationId)
  expect((await store.stock.read()).bread.outlet).toBe(2)
}, 30000)

test('OB-02A-03 revoke the session before commit and roll back ticket, order, stock and audit together', async () => {
  const { store, operationId, edit } = await reservedBread()
  const command = edit()
  const original = await store.holds.list()
  const stock = await store.stock.read()
  let checks = 0
  const failed = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks === 1, () => {
      void store.holds.amend(command, actor).then(resolve, reject)
    })
  })
  await expect(failed).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(2)
  expect(await store.holds.list()).toEqual(original)
  expect(await store.stock.read()).toEqual(stock)
  expect(await store.holds.ticket(operationId)).not.toHaveProperty('amendments')
  expect((await store.activity.read({ search: 'Kitchen amendment' })).events).toHaveLength(0)
  await store.holds.amend(command, actor)
  expect((await store.holds.ticket(operationId)).amendments).toHaveLength(1)
})
