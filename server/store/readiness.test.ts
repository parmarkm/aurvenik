import { mapCounter, operator } from '../../tests/hold-cancellation-fixture'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { reviewMaterials } from './saleMaterials'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from './index'
import { approveRecipe, reviewed, stockCoffee } from '../../tests/cleared-sale'

const fixed = () => new Date('2026-12-30T09:00:00Z')
const owner = { username: 'owner', role: 'admin' as const, current: () => true }
const drink = (quantity = 1) => ({
  service: 'Dine in' as const, menuRevision: 0, operationId: randomUUID(), items: [{ productId: 'coffee', quantity }],
})

async function practice() {
  const store = await openStore(undefined, fixed)
  onTestFinished(() => store.close())
  return store
}

test('OB-02C-02/06 a withdrawal and reapproval of the same recipe invalidate review but never a paid receipt', async () => {
  const store = await practice()
  await stockCoffee(store, 3)
  const first = await reviewed(store, drink())
  const old = await reviewed(store, drink())
  const paid = await store.checkout(first)
  const query = { version: 1 as const, productId: 'coffee', recipeRevision: 1, menuRevision: 0 }
  const { installationId, decisionRevision } = await store.recipes.readSaleRecipeApproval(query, owner)
  await store.recipes.setSaleRecipeApproval({
    ...query, installationId, decisionRevision, target: 'revoked', reason: 'Cup changed',
    operationId: randomUUID(), confirmed: true,
  }, owner)
  await expect(store.checkout(old)).rejects.toThrow(/Owner review/)
  await approveRecipe(store, 'coffee')
  await expect(store.checkout(old)).rejects.toThrow(/review changed/)
  expect(await store.checkout(first)).toEqual(paid)
  await expect(store.checkout({ ...first, reviewRef: '0'.repeat(64) })).rejects.toMatchObject({ statusCode: 409 })
  const second = await reviewed(store, old)
  expect(second.reviewRef).not.toBe(old.reviewRef)
  await expect(store.checkout(second, 'another')).rejects.toThrow(/review changed/)
  const replies = await Promise.all([store.checkout(second), store.checkout(second)])
  expect(replies[0]).toEqual(replies[1])
  const movements = (await store.inventory.read()).movements.filter(m => m.sale)
  expect(movements).toHaveLength(4)
  expect(new Set(movements.map(m => m.sale?.clearance?.decisionRevision))).toEqual(new Set([1, 3]))
  expect(new Set(movements.map(m => m.sale?.clearance?.operationId)).size).toBe(2)
  expect((await store.today()).count).toBe(2)
})

test('OB-02C-03/04 shared demand, scaled grams, tracked cups, a fresh explicit none and no reservation on read', async () => {
  const store = await practice()
  const edit = (revision: number, packaging: { name: string; units: number }[]) => store.recipes.save({
    operationId: randomUUID(), menuRevision: 0, productId: 'coffee', revision, change: { action: 'packaging', packaging },
  })
  await store.recipes.save({
    operationId: randomUUID(), productId: 'coffee', menuRevision: 0, revision: 0,
    change: { action: 'create', yieldUnits: 4, ingredients: [{ name: 'Coffee beans', grams: 73 }, { name: 'Milk', grams: 480 }] },
  })
  await edit(1, [{ name: 'Cup', units: 1 }])
  await approveRecipe(store, 'coffee')
  for (const [name, quantity] of [['Coffee beans', 74], ['Milk', 480]] as const) {
    await store.materials.receive({ name, quantity, kind: 'ingredient', operationId: randomUUID() }, 'chef')
  }
  const order = drink(2)
  const blocked = await store.reviewSaleReadiness(order)
  expect(blocked.issues).toMatchObject([{ productId: 'coffee', reason: 'SHORTAGE' }])
  expect(JSON.stringify(blocked)).not.toMatch(/Coffee beans|Milk|Cup|grams|history/)
  await store.materials.receive({ name: 'Cup', kind: 'packaging', quantity: 2, operationId: randomUUID() }, 'chef')
  const before = await store.inventory.read()
  const ready = await reviewed(store, order)
  expect(await reviewed(store, order)).toEqual(ready)
  expect(await store.inventory.read()).toEqual(before)
  await store.checkout(ready)
  const uses = async () => (await store.inventory.read()).movements.filter(m => m.sale)
  expect((await uses()).map(m => m.quantity).sort((a,b) => a-b)).toEqual([-240, -37, -2])
  await edit(2, [])
  expect((await store.reviewSaleReadiness(drink())).issues[0].reason).toBe('REVIEW_REQUIRED')
  await approveRecipe(store, 'coffee')
  const contenders = await Promise.all([reviewed(store, drink(2)), reviewed(store, drink(2))])
  const results = await Promise.allSettled(contenders.map(c => store.checkout(c)))
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect((await uses()).map(m => m.quantity).sort((a,b) => a-b)).toEqual([-240,-240,-37,-37,-2])
  expect((await store.today()).count).toBe(2)
})

test('OB-02C-08 a hold from a different outlet cannot be reviewed, claimed or issued', async () => {
  const store = await practice()
  const order = drink()
  await stockCoffee(store, 1)
  await store.holds.hold({ ...order, label: 'Old outlet' })
  const payment = await reviewed(store, order, operator)
  await mapCounter(store)
  const before = await store.inventory.read()
  const denied = { statusCode: 403 }
  await expect(store.reviewSaleReadiness(order, operator)).rejects.toMatchObject(denied)
  const claim = { operationId: order.operationId, claimId: randomUUID(), reviewRef: payment.reviewRef }
  await expect(store.holds.claim(claim, operator)).rejects.toMatchObject(denied)
  await expect(store.checkout(payment, operator)).rejects.toMatchObject(denied)
  expect(await store.inventory.read()).toEqual(before)
  expect((await store.today()).count).toBe(0)
})

test('OB-02C-05 only a complete legacy batch allocation avoids a second raw material issue', async () => {
  const db = new PGlite()
  onTestFinished(() => db.close())
  const product = { id: 'legacy', name: 'Loaf', price: 6000, category: 'Bakery', stockMode: 'made-to-order' as const, active: true }
  const menu = { revision: 0, products: [product] }
  const items = [{ productId: product.id, quantity: 2 }]
  const pick = { productId: product.id, quantity: 1, batch: 1 }
  const tx = drizzle(db)
  await expect(reviewMaterials(tx, items, menu, fixed(), [pick])).rejects.toThrow(/batch quantity/)
  const complete = await reviewMaterials(tx, items, menu, fixed(), [pick, { ...pick, batch: 2 }])
  expect(complete).toEqual({ items: [], lines: [], decisions: [], issues: [] })
})
