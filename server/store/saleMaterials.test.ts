import { approveRecipe, payReviewed, reviewed } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const clock = () => new Date('2026-12-18T07:00:00.000Z')
const service = 'Takeaway' as const
const actor = 'barista'

const drink = (quantity = 1, productId = 'coffee') => ({ productId, quantity })
const order = (...items: ReturnType<typeof drink>[]) => ({ operationId: randomUUID(), menuRevision: 0, service, items })
const receive = (store: Store, name: string, quantity: number, kind: 'ingredient' | 'packaging' = 'ingredient') =>
  store.materials.receive({ operationId: randomUUID(), name, kind, quantity }, 'chef')

async function fixture() {
  const store = await openStore(undefined, clock, true)
  onTestFinished(() => store.close())
  await approveRecipe(store, 'coffee')
  return store
}

async function claim(store: Store, items: ReturnType<typeof drink>[]) {
  const input = { ...order(...items), cartCommand: randomUUID(), claimId: randomUUID() }
  await store.stock.reserve({ orderId: input.operationId, command: input.cartCommand, items, service }, actor)
  return input
}

test('Cappuccino requires real deliveries before cash. Payment and retry issue one recipe per cup.', async () => {
  const store = await fixture()
  const input = await claim(store, [drink(2)])
  await expect(store.carts.claim(input, actor)).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  await receive(store, 'Coffee beans', 50)
  await expect(store.carts.claim(input, actor)).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  await receive(store, 'Milk', 500)
  const before = await store.inventory.read()
  Object.assign(input, await reviewed(store, input, actor))
  await store.carts.claim(input, actor)
  await store.carts.claim(input, actor)
  expect(await store.inventory.read()).toEqual(before)
  const pay = () => store.checkout(input, actor)
  const [receipt, retry] = await Promise.all([pay(), pay()])
  expect(retry).toEqual(receipt)
  expect((await store.today()).count).toBe(1)
  const { balances, movements } = await store.inventory.read()
  expect(balances).toMatchObject([{ name: 'Coffee beans', used: 36, onHand: 14 }, { name: 'Milk', used: 240, onHand: 260 }])
  const sale = { receipt: receipt.number, name: 'Cappuccino', ...drink(2), recipeRevision: 1 }
  expect(movements.filter(m => m.type === 'use')).toMatchObject([{ actor, sale }, { actor, sale }])
  const { events } = await store.activity.read({ search: 'receipt #' + receipt.number })
  expect(events).toHaveLength(2)
  expect(events[0].transactionId).toBe(events[1].transactionId)
}, 30_000)

test('material trace is historical and shows only actual usage by product and recipe revision', async () => {
  const store = await fixture()
  await receive(store, 'Coffee beans', 100)
  await receive(store, 'Milk', 600)
  const first = await reviewed(store, order(drink(2)), actor)
  const receipt = await store.checkout(first, actor)
  await payReviewed(store, order(drink()), actor)
  await store.recipes.save({
    operationId: randomUUID(), productId: 'coffee', menuRevision: 0, revision: 1,
    change: { action: 'set', ingredientId: 'sample-coffee-beans', grams: 20, expectedGrams: 18 },
  })
  expect(await store.checkout(first, actor)).toEqual(receipt)
  await approveRecipe(store, 'coffee')
  await payReviewed(store, order(drink(2)), actor)
  const trace = await store.materialTrace.read('ING-1001')
  const product = { name: 'Cappuccino', productId: 'coffee' }
  expect(trace.sales).toEqual([
    { ...product, recipeRevision: 2, sold: 2, used: 40 },
    { ...product, recipeRevision: 1, sold: 3, used: 54 },
  ])
  expect(trace.batches).toEqual([])
  expect(JSON.stringify(trace)).not.toMatch(/receipt|price|total|payment|cash|actor|orderId/i)
  expect((await store.inventory.read()).balances[0]).toMatchObject({ used: 94, onHand: 6 })
}, 30_000)

test('missing yields block payment. Scaled ingredient needs round up and packaging is per unit.', async () => {
  const store = await fixture()
  const edit = { menuRevision: 0, productId: 'latte' }
  const ingredients = [{ name: 'Milk', grams: 301 }]
  const packaging = [{ name: 'Paper cup', units: 2 }]
  await store.recipes.save({ ...edit, operationId: randomUUID(), revision: 0, change: { action: 'create', ingredients } })
  await store.recipes.save({
    menuRevision: 0, productId: 'chai', operationId: randomUUID(), revision: 0,
    change: { action: 'create', ingredients: [{ name: 'Water', grams: 100 }], yieldUnits: 1 },
  })
  await receive(store, 'Water', 100)
  await approveRecipe(store, 'chai')
  const input = order(drink(3, 'latte'), drink(1, 'chai'))
  await expect(store.checkout(input, actor)).rejects.toThrow(/Iced Latte .*yield/)
  await store.recipes.save({ ...edit, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 2 } })
  await store.recipes.save({ ...edit, operationId: randomUUID(), revision: 2, change: { action: 'packaging', packaging } })
  await receive(store, 'Milk', 500)
  await approveRecipe(store, 'latte')
  const before = await store.inventory.read()
  await expect(store.checkout(input, actor)).rejects.toThrow(/Iced Latte .*Insufficient stock/)
  expect(await store.inventory.read()).toEqual(before)
  expect((await store.today()).count).toBe(0)
  await receive(store, 'Paper cup', 6, 'packaging')
  expect((await payReviewed(store, input, actor)).number).toBe(1)
  const { balances } = await store.inventory.read()
  expect(balances.find(row => row.name === 'Milk')).toMatchObject({ used: 452, onHand: 48 })
  expect(balances.find(row => row.name === 'Paper cup')).toMatchObject({ used: 6, onHand: 0 })
  expect(balances.find(row => row.name === 'Water')).toMatchObject({ used: 100, onHand: 0 })
  expect((await store.materialTrace.read('PKG-0301')).sales).toMatchObject([{ sold: 3, used: 6 }])
}, 30_000)

test('shared ingredients are counted across all drinks before payment and at checkout', async () => {
  const store = await fixture()
  const edit = { menuRevision: 0, productId: 'chai' }
  const ingredients = [{ name: 'milk', grams: 100 }]
  await store.recipes.save({ ...edit, operationId: randomUUID(), revision: 0, change: { action: 'create', ingredients } })
  await store.recipes.save({ ...edit, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 1 } })
  await receive(store, 'Milk', 200)
  await receive(store, 'Coffee beans', 36)
  await approveRecipe(store, 'chai')
  const input = await claim(store, [drink(), drink(1, 'chai')])
  await expect(store.carts.claim(input, actor)).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  await receive(store, 'Milk', 20)
  Object.assign(input, await reviewed(store, input, actor))
  await store.carts.claim(input, actor)
  await payReviewed(store, order(drink()), actor)
  const before = await store.inventory.read()
  await expect(store.checkout(input, actor)).rejects.toThrow(/Masala Chai .*Insufficient stock/)
  expect(await store.inventory.read()).toEqual(before)
  expect((await store.today()).count).toBe(1)
  expect(await store.carts.list({ username: actor, admin: false })).toMatchObject([{ orderId: input.operationId }])
}, 30_000)
