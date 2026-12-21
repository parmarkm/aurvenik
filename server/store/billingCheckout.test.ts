import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test } from 'vitest'
import { productSales } from '../../shared/productSales'
import { dayWindow } from '../../shared/tradingDay'
import { actor, coffee, fixture, now, preservedHistory, service } from '../../tests/billingCheckoutFixture'
import { activityStore } from './activity'
import { write } from './activity/context'
import {
  cancelPreorder, issueBilledSale, previewBilledStock, readCounterReceipts,
  readPaidSale, readSales, reservePreorder, saleExists,
} from './checkout'
import { closingStore } from './closing'
import { readInventory } from './inventory'
import { readClosingSales, readPaidHistory, readPaidOrders, productSales as soldUnits } from './saleRows'
import { stockStore } from './stock'
import { openCarts } from './stockRows'

const tomorrow = '2026-12-22'
const ready = new Date(tomorrow + 'T09:30:00Z')
const bread = { productId: 'bread', quantity: 12 }
const items = [bread, coffee]
const admin = { username: actor, admin: true }

test('SAL-04 · original POS eligibility is independent of profiles, discounted gross and product totals agree', async () => {
  const db = await fixture(true)
  const unchanged = await preservedHistory(db)
  const order = { orderId: randomUUID(), service, items: [bread], totals: [71999], credit: false, preorder: false }
  const sale = await write(db, tx => issueBilledSale(tx, order, actor, ready))
  const report = await readSales(db, dayWindow(tomorrow, '00:00'))
  expect(report).toMatchObject({ count: 1, total: 71999, sales: [sale] })
  expect(sale.operationId).not.toContain(order.orderId)
  expect(sale).not.toHaveProperty('billing')
  expect(productSales(report).products).toMatchObject([{ ...bread, orders: 1, total: 71999 }])
  expect(await readPaidSale(db, sale.number)).toBeUndefined()
  await expect(write(db, tx => issueBilledSale(tx, order, actor, ready))).rejects.toThrow('changed or closed')
  expect((await readPaidHistory(db)).length).toBe(3)
  expect(await readPaidHistory(db).where(sql`false`)).toEqual([])
  expect(await readCounterReceipts(db, tomorrow)).toEqual([])
  await unchanged()
}, 60_000)

test('SAL-06 · credit depletes earlier stock and consumes ingredients, invalidating a close without cash', async () => {
  const db = await fixture()
  const closing = closingStore(db, () => ready, readClosingSales)
  await closing.saveSettings({ cutoff: '00:00', secondSigner: actor })
  const { day, version } = (await closing.view(false)).preview
  const counts = { 1: { bakery: 0, outlet: 12 } }
  const id = randomUUID()
  await closing.submit({ id, day, version, cash: 0, counts }, 'cashier')
  const order = { orderId: randomUUID(), service, items, totals: [72000, 12000], credit: true, preorder: false }
  const sale = await write(db, tx => issueBilledSale(tx, order, actor, ready))
  await expect(closing.sign(day, actor, id)).rejects.toThrow('Sales changed')
  expect((await closing.view(false)).recount).toMatchObject({
    cash: 0, orders: 0, creditOrders: 1, stock: [{ sold: 12, reserved: 0, outlet: 0 }],
  })
  expect(await readPaidSale(db, sale.number)).toBeUndefined()
  expect(await readPaidOrders(db, [sale.operationId])).toEqual([])
  expect(await readPaidHistory(db).where(sql`true`)).toEqual([])
  expect((await soldUnits(db, day)).rows).toEqual(expect.arrayContaining([expect.objectContaining(bread)]))
  const used = (await readInventory(db, ready)).movements.filter(line => line.sale?.receipt === sale.number)
  expect(used.map(line => line.quantity).sort((a, b) => a - b)).toEqual([-120, -18])
  expect((await activityStore(db).read({ search: 'Credit sale' })).events).toHaveLength(1)
}, 60_000)

test('SAL-07/08 · bookings isolate the last pieces from carts, cancellation and failed issue release safely', async () => {
  const db = await fixture()
  const stock = stockStore(db, () => tomorrow, saleExists, () => ready)
  const orderId = randomUUID()
  const book = (date: string) => write(db, tx => reservePreorder(tx, orderId, items, date, now))
  await expect(book('2027-01-01')).rejects.toThrow('fewer unreserved')
  expect(await book(tomorrow)).toMatchObject([bread])
  expect(await openCarts(db, admin)).toEqual([])
  const cart = { orderId, command: randomUUID(), items: [bread] }
  await expect(stock.reserve(cart, actor)).rejects.toThrow('fewer unreserved')
  const order = { orderId, service, items, totals: [72000, 12000], credit: false, preorder: true }
  await expect(write(db, async tx => {
    await issueBilledSale(tx, order, actor, ready)
    throw new Error('journal unavailable')
  })).rejects.toThrow('journal unavailable')
  expect(await readPaidHistory(db)).toEqual([])
  expect((await readInventory(db, now)).movements.filter(line => line.sale)).toEqual([])
  expect((await stock.read()).bread.outlet).toBe(0)
  await expect(write(db, tx => issueBilledSale(tx, order, actor, new Date('2027-01-01')))).rejects.toThrow('expired')
  await write(db, tx => cancelPreorder(tx, orderId))
  expect((await stock.read()).bread.outlet).toBe(12)
  await expect(write(db, tx => issueBilledSale(tx, order, actor, ready))).rejects.toThrow('changed or closed')
  expect((await stock.reserve(cart, actor)).allocation).toMatchObject([bread])
}, 60_000)

test('SAL-08 · read-only reviews respect pickup expiry and the first reservation, including for direct issue', async () => {
  const db = await fixture()
  const orderId = randomUUID()
  const order = { orderId, items, preorder: false }
  const preview = (readyDay: string) => previewBilledStock(db, { ...order, readyDay }, now)
  await expect(preview('2027-01-01')).rejects.toThrow('fewer unreserved')
  const planned = await preview(tomorrow)
  expect(planned).toMatchObject([bread])
  expect(await preview(tomorrow)).toEqual(planned)
  const stock = stockStore(db, () => tomorrow, saleExists, () => ready)
  expect((await stock.read()).bread.outlet).toBe(12)
  expect(await write(db, tx => reservePreorder(tx, orderId, items, tomorrow, now))).toEqual(planned)
  const competing = { ...order, orderId: randomUUID() }
  await expect(previewBilledStock(db, competing, ready)).rejects.toThrow('fewer unreserved')
  const booked = { ...order, preorder: true }
  expect(await previewBilledStock(db, booked, ready)).toEqual(planned)
  const approval = { ...booked, service, totals: [72000, 12000], credit: false }
  const sale = await write(db, tx => issueBilledSale(tx, approval, actor, ready))
  expect(sale.batches).toEqual(planned)
  expect((await stock.read()).bread.outlet).toBe(0)
  await expect(write(db, tx => cancelPreorder(tx, orderId))).rejects.toThrow('no longer open')
}, 60_000)
