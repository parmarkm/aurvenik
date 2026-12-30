import { approveRecipe, reviewed } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { insertBatch } from '../batchRows'
import { openStore } from '../index'
import { readInventory } from '../inventory'
import { readMaterialCatalog } from '../materialCatalog'
import { readDemand } from '../planningDemand'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2025-12-14'
const tomorrow = '2025-12-15'
const today = new Date('2026-12-14T20:00:00Z')
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })
const bread = { productId: 'bread', menuRevision: 0 }
const plan = (store: Store, recipeRevision: number, manufactured = day, days = 2) =>
  store.batches.save({ ...bread, ...move(10), recipeRevision, manufactured, days })

async function prepare(store: Store) {
  for (const name of ['Wheat flour', 'Salt', 'Water', 'Sourdough starter', 'Coffee beans', 'Milk']) {
    await store.materials.receive({ ...move(5000), name, kind: 'ingredient' }, 'chef')
  }
  await store.materials.receive({ ...move(40), name: 'Bread bag', kind: 'packaging' }, 'chef')
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 10 } })
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 2,
    change: { action: 'packaging', packaging: [{ name: 'Bread bag', units: 2 }] } })
  await plan(store, 3)
  await store.batches.schedule(1, { expectedReadyAt: day + 'T12:00+05:30', startQuantity: 10, revision: 0 })
  await store.batches.complete(1, 7)
  await store.batches.dispatch(1, move(6))
  await store.batches.receive(1, move(6))
}

async function sell(store: Store, quantity: number) {
  const items = [{ productId: 'bread', quantity }, { productId: 'coffee', quantity }]
  const sale = { operationId: randomUUID(), items, service: 'Takeaway' as const }
  await store.stock.reserve({ orderId: sale.operationId, command: randomUUID(), items })
  await approveRecipe(store, 'coffee')
  Object.assign(sale, await reviewed(store, sale))
  await store.checkout(sale)
  await store.checkout(sale)
}

async function legacyPlan(path: string) {
  const client = new PGlite(path)
  try {
    await insertBatch(drizzle(client), {
      operationId: randomUUID(), fingerprint: 'legacy',
      snapshot: {
        ...bread, quantity: 10, recipeRevision: 2, name: 'Sourdough Loaf', days: 1, manufactured: day, expiry: tomorrow,
        ingredients: [{ id: 'flour', name: 'Wheat flour', grams: 500 }], packaging: [{ name: 'Bread bag', units: 1 }],
      },
    })
  } finally { await client.close() }
}

async function fixture() {
  const path = await mkdtemp(join(tmpdir(), 'aurvenik-planning-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  let now = new Date(day + 'T09:00:00+05:30')
  const store = await openStore(path, () => now, true)
  const set = (time: Date) => { now = time }
  return { path, store, set }
}

async function load(path: string) {
  const client = new PGlite(path)
  try {
    return await drizzle(client).transaction(async tx => {
      const items = await readMaterialCatalog(tx)
      const view = await readInventory(tx, today)
      const first = await readDemand(tx, items, view, today)
      expect(await readDemand(tx, items, view, today)).toEqual(first)
      expect(await readInventory(tx, today)).toEqual(view)
      return first
    })
  } finally { await client.close() }
}

test('sales use paid batches, actual output and direct deductions across IST midnight, even a year later', async () => {
  const { path, store, set } = await fixture()
  try {
    await prepare(store)
    await sell(store, 2)
    await sell(store, 1)
    set(new Date(day + 'T18:30:00Z'))
    await sell(store, 1)
    await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items: [{ productId: 'bread', quantity: 1 }] })
    await store.materialIssues.save({ ...move(12), kind: 'ingredient', name: 'Milk', reason: 'Testing',
      revision: (await store.inventory.read()).revision }, 'chef')
    await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 3, change: { action: 'yield', units: 4 } })
    const coffee = (await store.menu.read()).products.find(product => product.id === 'coffee')!
    await store.menu.save({ product: { ...coffee, active: false }, revision: 0, operationId: randomUUID() })
  } finally { await store.close() }
  const result = await load(path)
  const amounts = (code: string) => result.sales.filter(row => row.code === code).map(row => [row.day, row.quantity])
  expect(amounts('ING-0001')).toEqual([[day, 500 * 3 / 7], [tomorrow, 500 / 7]])
  expect(amounts('PKG-0001')).toEqual([[day, 20 * 3 / 7], [tomorrow, 20 / 7]])
  expect(amounts('ING-0312')).toEqual([[day, 360], [tomorrow, 120]])
  expect(result.linkedCodes).not.toContain('ING-0312')
  expect(result.plans).toEqual([])
  expect(JSON.stringify(result)).not.toMatch(/total|price|receipt|actor|supplier|revenue|review|operationId/i)
}, 30_000)

test('a sale with no recipe yield counts measured packaging only, even after a yield is added', async () => {
  const { path, store: original } = await fixture()
  await original.close()
  await legacyPlan(path)
  const store = await openStore(path, () => new Date(day + 'T09:00:00+05:30'), true)
  try {
    await store.materials.receive({ ...move(10), name: 'Bread bag', kind: 'packaging' }, 'chef')
    await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1,
      change: { action: 'packaging', packaging: [{ name: 'Bread bag', units: 1 }] } })
    await store.batches.complete(1, 8)
    await store.batches.dispatch(1, move(3))
    await store.batches.receive(1, move(3))
    const orderId = randomUUID()
    const items = [{ productId: 'bread', quantity: 3 }]
    await store.stock.reserve({ orderId, command: randomUUID(), items })
    await store.checkout({ operationId: orderId, items, service: 'Takeaway' })
    await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 2, change: { action: 'yield', units: 8 } })
  } finally { await store.close() }
  const result = await load(path)
  expect(result.sales).toEqual([{ day, code: 'PKG-0001', quantity: 3 }])
}, 30_000)

test('pending plans use each saved recipe and exclude started and stale plans', async () => {
  const { path, store, set } = await fixture()
  try {
    await prepare(store)
    await plan(store, 3)
    set(today)
    await plan(store, 3, '2026-12-15')
    await store.batches.schedule(3, { expectedReadyAt: '2026-12-15T12:00+05:30', startQuantity: 10, revision: 0 })
    await plan(store, 3, '2026-12-15')
    await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 3, change: { action: 'yield', units: 5 } })
    await store.batches.save({ ...move(12), productId: 'pineapple', menuRevision: 0, recipeRevision: 1,
      manufactured: '2026-12-15', days: 3 })
    set(new Date('2026-12-16T03:00:00Z'))
    await plan(store, 4, '2026-12-16')
  } finally { await store.close() }
  const result = await load(path)
  expect(result.today).toEqual('2026-12-15')
  expect(result.linkedCodes).toEqual(expect.arrayContaining(['ING-0001', 'ING-0002', 'PKG-0001', 'ING-0312']))
  expect(result.plans.filter(row => row.code === 'ING-0001')).toEqual([
    { day: '2026-12-15', code: 'ING-0001', quantity: 500 }, { day: '2026-12-16', code: 'ING-0001', quantity: 1000 },
  ])
  expect(result.plans.filter(row => row.code === 'ING-0002')).toEqual([{ day: '2026-12-15', code: 'ING-0002', quantity: 6000 }])
  expect(result.plans.filter(row => row.code === 'PKG-0001').map(row => row.quantity)).toEqual([20, 20])
  expect(result.sales).toEqual([])
}, 30_000)
