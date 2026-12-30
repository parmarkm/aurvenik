import { approveRecipe, payReviewed, reviewed } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from './index'

const day = '2026-12-18'
const latte = { productId: 'latte', menuRevision: 0 }
const ingredients = [{ name: 'Coffee beans', grams: 72 }, { name: 'Milk', grams: 480 }]

async function fourServings() {
  const store = await openStore(undefined, () => new Date(day + 'T09:00:00+05:30'), true)
  onTestFinished(() => store.close())
  for (const { name, grams } of ingredients) {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: grams }, 'chef')
  }
  await store.recipes.save({
    ...latte, operationId: randomUUID(), revision: 0, change: { action: 'create', ingredients, yieldUnits: 4 },
  })
  return store
}

function order(quantity: number) {
  return {
    operationId: randomUUID(), menuRevision: 0, service: 'Dine in' as const,
    items: [{ productId: latte.productId, quantity }],
  }
}

test('a four-serving café recipe can sell one then three cups but cannot enter bakery production', async () => {
  const store = await fourServings()
  await expect(store.batches.save({
    ...latte, operationId: randomUUID(), recipeRevision: 1, quantity: 4, manufactured: day, days: 1,
  })).rejects.toThrow(/Bakery batch/)

  await approveRecipe(store, 'latte')
  await payReviewed(store, order(1), 'barista')
  expect((await store.inventory.read()).balances).toMatchObject([
    { name: 'Coffee beans', used: 18, available: 54 }, { name: 'Milk', used: 120, available: 360 },
  ])

  const remaining = await reviewed(store, order(3), 'barista')
  const pay = () => store.checkout(remaining, 'barista')
  const [receipt, retry] = await Promise.all([pay(), pay()])
  expect(retry).toEqual(receipt)
  expect((await store.today()).count).toBe(2)
  expect((await store.batches.read()).plans).toEqual([])
  expect((await store.inventory.read()).balances).toMatchObject([
    { name: 'Coffee beans', used: 72, available: 0 }, { name: 'Milk', used: 480, available: 0 },
  ])
}, 30_000)
