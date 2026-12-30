import { reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { Checkout } from '../../shared/contracts'
import type { MenuProduct } from '../../shared/products'
import { StockError } from '../../shared/stock'
import { receiveBreadIngredients } from '../../tests/bakery-store'
import { openStore } from './index'
import { preparePracticeStock } from './practiceStock'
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
  await receiveBreadIngredients(store)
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
  await stockCoffee(store, 1)
  Object.assign(sale, await reviewed(store, sale))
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
  await stockCoffee(store, 1)
  Object.assign(valid, await reviewed(store, valid))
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

test('a legacy item without a barcode still uses stock unless made to order', () => {
  expect(summarizeStock([], [product]).bread).toEqual(blank)
  expect(summarizeStock([lot], [product]).bread.outlet).toBe(1)
  expect(stockItems([bread], [lot], [product])).toEqual([bread])
  const drink = { ...product, stockMode: 'made-to-order' as const }
  expect(stockItems([bread], [], [drink])).toEqual([])
  expect(summarizeStock([], [drink]).bread).toBeUndefined()
  const archived = { ...product, active: false }
  expect(summarizeStock([lot], [archived]).bread).toEqual({ ...blank, ruleLocked: true })
  expect(() => stockItems([bread], [lot], [archived])).toThrow('unavailable')
})

test('clearing a product barcode keeps its received batches, reservation priority and expiry checks', async () => {
  let now = new Date(day + 'T09:00:00Z')
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  await preparePracticeStock(store)
  const loaf = (await store.menu.read()).products.find(item => item.id === bread.productId)!
  const menu = await store.menu.save({ product: { ...loaf, barcode: undefined }, operationId: randomUUID(), revision: 0 })
  const sale = order([{ ...bread, quantity: 11 }], menu.revision)
  await store.stock.reserve({ command: randomUUID(), orderId: sale.operationId, items: sale.items })
  await store.holds.hold({ ...sale, label: 'First pickup' })
  expect((await store.stock.read()).bread.outlet).toBe(1)
  await blocked(store, order([{ ...bread, quantity: 2 }], menu.revision))
  const claim = { operationId: sale.operationId, claimId: randomUUID() }
  await store.holds.claim(claim)
  const paid = await store.checkout({ ...sale, ...claim })
  expect(paid.batches).toEqual([{ productId: loaf.id, quantity: 11, batch: 1 }])
  expect(await store.checkout({ ...sale, ...claim })).toEqual(paid)
  now = new Date('2026-12-24T09:00:00Z')
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await blocked(store, order([bread], menu.revision))
}, 30_000)
