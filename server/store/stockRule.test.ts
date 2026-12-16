import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { Checkout } from '../../shared/contracts'
import type { MenuProduct } from '../../shared/products'
import { StockError } from '../../shared/stock'
import { openStore } from './index'
import { stockItems, summarizeStock } from './stockAllocation'

const day = '2026-12-16'
const blank = { bakery: 0, outlet: 0, batches: [] }
const coffee = { productId: 'coffee', quantity: 1 }
const bread = { productId: 'bread', quantity: 1 }
type Store = Awaited<ReturnType<typeof openStore>>

async function setup() {
  const store = await openStore(undefined, () => new Date(day + 'T09:00:00Z'))
  onTestFinished(() => store.close())
  return store
}

function order(items: Checkout['items'], menuRevision = 0) {
  return { operationId: randomUUID(), items, service: 'Takeaway' as const, menuRevision }
}

async function blocked(store: Store, sale: ReturnType<typeof order>, scan?: number) {
  const request = { command: randomUUID(), orderId: sale.operationId, items: sale.items, scan }
  await expect(store.stock.reserve(request)).rejects.toBeInstanceOf(StockError)
  await expect(store.holds.hold({ ...sale, label: 'Pickup' })).rejects.toBeInstanceOf(StockError)
  await expect(store.checkout(sale)).rejects.toBeInstanceOf(StockError)
}

test('a stocked product is unavailable before its first plan, through transit, and again at zero', async () => {
  const store = await setup()
  const sale = order([coffee, bread])
  expect((await store.stock.read()).bread).toEqual(blank)
  await blocked(store, sale)
  const { number } = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), quantity: 1, days: 7, manufactured: day, menuRevision: 0, recipeRevision: 1,
  })
  await blocked(store, sale, number)
  await store.batches.complete(number, 1)
  await blocked(store, sale)
  await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 1 })
  await blocked(store, sale, number)
  await store.batches.receive(number, { operationId: randomUUID(), quantity: 1 })
  expect(await store.holds.list()).toEqual([])
  expect((await store.today()).count).toBe(0)
  await store.stock.reserve({ orderId: sale.operationId, items: sale.items, command: randomUUID(), scan: number })
  const paid = await store.checkout(sale)
  expect(paid).toMatchObject({ total: 18000, batches: [{ ...bread, batch: number }] })
  await blocked(store, order([bread]))
  expect(await store.checkout(sale)).toEqual(paid)
  expect((await store.today()).count).toBe(1)
}, 30_000)

test('a cart for a made-to-order item cannot also bill a purchased item before receipt', async () => {
  const store = await setup()
  const menu = await store.menu.save({
    revision: 0, operationId: randomUUID(),
    product: { name: 'Lime water', price: 1000, active: true, category: 'Drinks', stockMode: 'purchased', barcode: '00112233' },
  })
  const bottle = { productId: menu.products.at(-1)!.id, quantity: 1 }
  const stock = await store.stock.read()
  expect(stock.coffee).toBeUndefined()
  expect(stock[bottle.productId]).toEqual(blank)
  await blocked(store, order([bottle], menu.revision))
  const valid = order([coffee], menu.revision)
  const command = randomUUID()
  await store.stock.reserve({ orderId: valid.operationId, command, items: valid.items })
  const invalid = { ...valid, items: [coffee, bottle] }
  await expect(store.checkout(invalid)).rejects.toBeInstanceOf(StockError)
  await expect(store.checkout(valid)).resolves.toMatchObject({ total: 12000 })
}, 30_000)

const product: MenuProduct = { id: 'bread', name: 'Bread', category: 'Bakery', price: 6000, active: true }
const lot = { productId: product.id, number: 1, bakery: 0, outlet: 1, expiry: day }

test('legacy products default to stock control and an existing batch always retains tracking', () => {
  const legacy = { ...product, barcode: '012345' }
  expect(summarizeStock([], [legacy]).bread).toEqual(blank)
  expect(stockItems([bread], [], [legacy])).toEqual([bread])
  const changed = { ...legacy, stockMode: 'made-to-order' as const }
  expect(stockItems([bread], [lot], [changed])).toEqual([bread])
  expect(summarizeStock([lot], [changed]).bread.outlet).toBe(1)
})

test.each([undefined, '', '123', 'P000001'])('a missing or invalid barcode (%s) prevents sale even with a received lot', barcode => {
  const item = { ...product, barcode }
  expect(summarizeStock([], [item]).bread).toEqual(blank)
  expect(summarizeStock([lot], [item]).bread).toEqual({ ...blank, ruleLocked: true })
  expect(() => stockItems([bread], [lot], [item])).toThrow('barcode')
  expect(() => stockItems([bread], [], [{ ...item, stockMode: 'made-to-order' }])).toThrow('barcode')
})
