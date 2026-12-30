import { payReviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { catalog } from '../../shared/catalog'
import type { Held } from '../../shared/holds'
import { reservePracticeOrder } from '../../tests/reservation-fixture'
import { createHolds, find } from './holdRows'
import { heldStore } from './holds'
import { openStore } from './index'
import { createMenu, menuStore } from './products'

const clock = () => new Date('2026-12-13T10:15:00Z')
const createdAt = clock().toISOString()
const conflict = { statusCode: 409 }
const items = [{ productId: 'bread', quantity: 1 }, { productId: 'coffee', quantity: 2 }]
const service = 'Takeaway'
const label = 'Table 4'

function expected(number: number, coffee: string) {
  return {
    number, label, service, createdAt,
    lines: [{ name: 'Sourdough Loaf', quantity: 1 }, { name: coffee, quantity: 2 }],
  }
}

function rename(name: string, revision: number) {
  return { operationId: randomUUID(), revision, product: { ...catalog[0], active: true, name } }
}

test('the original price-free ticket survives replay and a menu rename until payment succeeds', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(store.close)
  const { holds, menu, today } = store
  const operationId = randomUUID()
  const basket = { operationId, service, items, menuRevision: 0 } as const
  const order = { ...basket, label }
  await reservePracticeOrder(store, order)
  const saved = await holds.hold(order)
  expect(saved).toStrictEqual({ ...order, createdAt })
  await menu.save(rename('Filter Coffee', 0))
  expect(await holds.hold({ ...order, items: items.toReversed() })).toStrictEqual(saved)
  const ticket = expected(1, 'Cappuccino')
  expect(await holds.ticket(operationId)).toStrictEqual(ticket)
  expect(await holds.ticket(operationId)).toStrictEqual(ticket)
  expect(await holds.list()).toStrictEqual([saved])
  expect((await today()).count).toBe(0)
  await expect(store.checkout(basket)).rejects.toMatchObject({ statusCode: 412 })
  expect(await holds.ticket(operationId)).toStrictEqual(ticket)
  await stockCoffee(store, 2)
  await payReviewed(store, { ...basket, menuRevision: 1 })
  await expect(holds.ticket(operationId)).rejects.toMatchObject(conflict)
  expect((await today()).count).toBe(1)
})

async function legacyOrders(client: PGlite, current: Held, stale: Held) {
  await client.exec(`CREATE TABLE counter_holds (
    operation_id text PRIMARY KEY, sequence serial NOT NULL, fingerprint text NOT NULL,
    state text NOT NULL, active_label text UNIQUE, held jsonb
  )`)
  for (const order of [current, stale]) {
    await client.query(`INSERT INTO counter_holds(operation_id, fingerprint, state, active_label, held)
      VALUES ($1, 'legacy', 'active', $2, $3)`, [order.operationId, order.label, JSON.stringify(order)])
  }
}

async function upgrade() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await createMenu(db)
  const menu = menuStore(db)
  await menu.save(rename('Filter Coffee', 0))
  const current: Held = { operationId: randomUUID(), service, items, menuRevision: 1, label, createdAt }
  const stale = { ...current, operationId: randomUUID(), label: 'Table 5', menuRevision: 0 }
  await legacyOrders(client, current, stale)
  await createHolds(db)
  return { db, menu, current, stale, holds: heldStore(db, clock, async () => false) }
}

test('upgrade captures only provable names and discard erases the ticket lines', async () => {
  const { db, menu, current, stale, holds } = await upgrade()
  const { operationId } = current
  await menu.save(rename('Americano', 1))
  await createHolds(db)
  expect(await holds.ticket(operationId)).toStrictEqual(expected(1, 'Filter Coffee'))
  await expect(holds.ticket(stale.operationId)).rejects.toMatchObject({
    ...conflict, message: expect.stringContaining('menu changed'),
  })
  expect(await holds.list()).toStrictEqual([stale, current])
  await expect(holds.ticket('invalid')).rejects.toMatchObject({ statusCode: 400 })
  await expect(holds.ticket(randomUUID())).rejects.toMatchObject(conflict)
  await holds.discard(operationId)
  await expect(holds.ticket(operationId)).rejects.toMatchObject(conflict)
  expect(await find(db, operationId)).toMatchObject({ ticketLines: null, held: null })
})

test('OB-02B-06 an unticketed legacy order can be cleared safely without inventing a cancellation', async () => {
  const { holds, stale, db } = await upgrade()
  const { operationId } = stale
  const command = { orderId: operationId, expectedRevision: 0, operationId: randomUUID() }
  await expect(holds.reviewCancellation(operationId, 'fixture-owner')).rejects.toMatchObject(conflict)
  await expect(holds.cancelHeldOrder(command, 'fixture-owner')).rejects.toMatchObject(conflict)
  expect(await holds.discard(operationId)).toEqual({ operationId })
  expect(await find(db, operationId)).toMatchObject({ state: 'discarded', held: null, ticketLines: null })
  const notices = await db.$client.query('SELECT cancellation FROM counter_holds WHERE state = $1', ['discarded'])
  expect(notices.rows).toEqual([{ cancellation: null }])
})
