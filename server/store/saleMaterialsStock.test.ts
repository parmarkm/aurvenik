import { approveRecipe, reviewed } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from './index'
import { createMenu, readMenu } from './products'
import { createRecipes, readRecipe, recipeStore } from './recipes'
import { checkSaleMaterials } from './saleMaterials'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-18'
const tomorrow = '2026-12-19'
const actor = 'barista'
const order = () => ({
  operationId: randomUUID(), menuRevision: 0, service: 'Dine in' as const, items: [{ productId: 'coffee', quantity: 1 }],
})

async function setup() {
  let now = new Date(day + 'T09:00:00+05:30')
  const store = await openStore(undefined, () => now, true)
  onTestFinished(() => store.close())
  await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Milk', quantity: 500 }, 'chef')
  await approveRecipe(store, 'coffee')
  return { store, expire: () => { now = new Date(tomorrow + 'T00:00:00+05:30') } }
}

async function beans(store: Store, lot: string, quantity: number, expiry: string) {
  const lines = [{ code: 'ING-1001', quantity, amount: 12000, tax: 0, lot, expiry }]
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Roastery', invoiceDate: day, invoiceNumber: lot, lines,
  }, 'chef')
  return bill.lines[0].receiptId
}

test('held orders deduct only at payment with the earliest unexpired, unheld lots', async () => {
  const { store } = await setup()
  const later = await beans(store, 'Later', 10, tomorrow)
  const sooner = await beans(store, 'Sooner', 10, day)
  const { revision } = await store.inventory.read()
  await store.inventory.save({
    operationId: randomUUID(), action: 'dispose', name: 'Coffee beans', kind: 'ingredient', revision,
    quantity: 2, receiptId: sooner, reason: 'Spillage',
  }, 'chef')
  const input = order()
  await store.holds.hold({ ...input, label: 'Patio' }, actor)
  const before = await store.inventory.read()
  const claim = { operationId: input.operationId, claimId: randomUUID() }
  const { reviewRef } = await reviewed(store, input, actor)
  Object.assign(claim, { reviewRef })
  await store.holds.claim(claim, actor)
  expect(await store.inventory.read()).toEqual(before)
  await store.checkout({ ...input, ...claim }, actor)
  const { movements, balances } = await store.inventory.read()
  expect(movements.find(line => line.sale && line.name === 'Coffee beans')?.picks).toEqual([
    { receiptId: sooner, quantity: 8 }, { receiptId: later, quantity: 10 },
  ])
  expect(balances[0]).toMatchObject({ used: 18, available: 0, onHand: 2, pending: 2 })
  await expect(store.checkout(order(), actor)).rejects.toThrow(/Cappuccino .*Insufficient stock/)
}, 30_000)

test('a shortage after expiry blocks a held payment and leaves the ticket and materials intact', async () => {
  const { store, expire } = await setup()
  await beans(store, 'Soon', 30, day)
  const input = order()
  await store.holds.hold({ ...input, label: 'Patio' }, actor)
  expire()
  const before = await store.inventory.read()
  await expect(store.holds.claim({ operationId: input.operationId, claimId: randomUUID() })).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  await expect(store.checkout(input, actor)).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  expect(await store.inventory.read()).toEqual(before)
  expect(await store.holds.list()).toMatchObject([input])
  expect((await store.today()).count).toBe(0)
}, 30_000)

test('only one payment can consume the final serving', async () => {
  const { store } = await setup()
  await beans(store, 'Last', 18, day)
  const orders = await Promise.all([reviewed(store, order(), actor), reviewed(store, order(), actor)])
  const results = await Promise.allSettled(orders.map(input => store.checkout(input, actor)))
  expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect((await store.inventory.read()).balances).toMatchObject([{ used: 18 }, { used: 120 }])
  expect((await store.today()).count).toBe(1)
}, 30_000)

test('startup preserves existing recipes and skips a legacy drink fulfilled from a finished batch', async () => {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await createMenu(db)
  await createRecipes(db)
  const saved = await recipeStore(db).save({
    productId: 'coffee', operationId: randomUUID(), menuRevision: 0, revision: 0,
    change: { action: 'create', ingredients: [{ name: 'Custom roast', grams: 12 }] },
  })
  await createRecipes(db, true)
  await createRecipes(db, true)
  expect(await readRecipe(db, 'coffee')).toEqual(saved)
  const batches = [{ productId: 'coffee', batch: 1, quantity: 1 }]
  await checkSaleMaterials(db, order().items, await readMenu(db), new Date(day), batches)
}, 30_000)

test('internal planning identifies exact material deficits without sending quantities to the cashier', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-needs-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const now = new Date(day + 'T08:00:00Z')
  const store = await openStore(dir, () => now, true)
  try {
    await store.recipes.save({
      productId: 'chai', menuRevision: 0, revision: 0, operationId: randomUUID(),
      change: { action: 'create', ingredients: [{ name: 'Milk', grams: 100 }], yieldUnits: 1 },
    })
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Coffee beans', quantity: 18 }, 'chef')
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Milk', quantity: 200 }, 'chef')
    await approveRecipe(store, 'coffee')
    await approveRecipe(store, 'chai')
    const input = { ...order(), items: [...order().items, { productId: 'chai', quantity: 1 }] }
    const review = await store.reviewSaleReadiness(input, actor)
    expect(review.status).toBe('blocked')
    expect(review.issues.map(issue => issue.reason)).toEqual(['SHORTAGE', 'SHORTAGE'])
    expect(JSON.stringify(review)).not.toMatch(/Milk|20 g|Coffee beans/)
  } finally { await store.close() }
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    const menu = await readMenu(db)
    const both = [...order().items, { productId: 'chai', quantity: 1 }]
    await expect(checkSaleMaterials(db, both, menu, now)).rejects.toThrow(/Insufficient Milk.*Short by 20 g/)
    const pair = [{ productId: 'coffee', quantity: 2 }]
    await expect(checkSaleMaterials(db, pair, menu, now)).rejects.toThrow(/Insufficient Coffee beans.*Short by 18 g/)
  } finally { await client.close() }
}, 60_000)
