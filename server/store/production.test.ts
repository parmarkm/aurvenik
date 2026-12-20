import { insertBatch } from './batchRows'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { batchStore, createBatches } from './batches'
import { receiveBreadIngredients } from '../../tests/bakery-store'
import { openStore } from './index'

const now = '2026-12-13T08:00:00.000Z'
const start = { expectedReadyAt: '2026-12-13T16:30+05:30', revision: 0 }
const bread = { productId: 'bread', menuRevision: 0 }
const packaging = [{ name: 'Bread bag', units: 2 }]

async function setup(yieldUnits?: number) {
  const store = await openStore(undefined, () => new Date(now))
  onTestFinished(() => store.close())
  const { revision } = await store.recipes.save({
    ...bread, operationId: randomUUID(), revision: 1, change: { action: 'packaging', packaging },
  })
  const recipe = yieldUnits ? await store.recipes.save({
    ...bread, operationId: randomUUID(), revision, change: { action: 'yield', units: yieldUnits },
  }) : { revision }
  const plan = (quantity = 10) => store.batches.save({
    ...bread, operationId: randomUUID(), recipeRevision: recipe.revision, quantity, manufactured: '2026-12-13', days: 7,
  })
  const bags = (quantity: number) => store.materials.receive({
    operationId: randomUUID(), kind: 'packaging', name: 'Bread bag', quantity,
  }, 'chef')
  return { store, bags, plan }
}

test('first production uses the reviewed recipe once, even after editing, retries, ETA changes and lower output', async () => {
  const { store, plan, bags } = await setup(8)
  const batch = await plan(16)
  await store.recipes.save({ ...bread, revision: 3, operationId: randomUUID(), change: { action: 'packaging', packaging: [] } })
  for (const { name, grams } of batch.ingredients) {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: grams }, 'chef')
  }
  await bags(20)
  await expect(store.batches.schedule(batch.number, { ...start, startQuantity: 6 }, 'chef')).rejects.toThrow('whole recipes')
  expect((await store.inventory.read()).movements.some(row => row.type === 'use')).toBe(false)
  const schedule = () => store.batches.schedule(batch.number, { ...start, startQuantity: 8 }, 'chef')
  const [first, retry] = await Promise.all([schedule(), schedule()])
  expect(retry).toEqual(first)
  expect(first.materialUse).toEqual({ quantity: 8, at: now, actor: 'chef' })
  const updated = await store.batches.schedule(batch.number, { revision: 1, expectedReadyAt: '2026-12-13T12:00Z' }, 'owner')
  expect(updated.production?.startQuantity).toEqual(8)
  await store.batches.complete(batch.number, 5, 'owner')
  const { movements, balances } = await store.inventory.read()
  expect(movements.filter(row => row.type === 'use')).toHaveLength(5)
  expect(balances).toContainEqual(expect.objectContaining({ name: 'Bread bag', used: 16, available: 4 }))
  expect(balances).toContainEqual(expect.objectContaining({ name: 'Wheat flour', used: 500, available: 0 }))
  expect(balances).toContainEqual(expect.objectContaining({ name: 'Water', used: 350 }))
}, 30_000)

test('an unapproved shortage rolls back the whole start, explicit exception retains reason and is actor-bound', async () => {
  const { store, plan } = await setup(10)
  const { number } = await plan()
  const schedule = (input = {}, actor = 'chef') => store.batches.schedule(number, { ...start, ...input }, actor)
  await expect(schedule({ startQuantity: 11 })).rejects.toMatchObject({ statusCode: 400 })
  await expect(schedule({ shortageReason: '  ' })).rejects.toMatchObject({ statusCode: 400 })
  await expect(schedule()).rejects.toMatchObject({ statusCode: 409 })
  expect((await store.batches.read()).plans[0].production).toBeUndefined()
  expect((await store.inventory.read()).movements).toEqual([])
  const exception = { shortageReason: 'Stock delivered, entry pending', inventoryRevision: (await store.inventory.read()).revision }
  const first = await schedule(exception)
  expect(await schedule(exception)).toEqual(first)
  await expect(schedule(exception, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  await expect(schedule({ ...exception, shortageReason: 'New reason' })).rejects.toMatchObject({ statusCode: 409 })
  await expect(schedule({ ...exception, startQuantity: 8 })).rejects.toMatchObject({ statusCode: 409 })
  const { movements } = await store.inventory.read()
  expect(movements).toHaveLength(5)
  expect(movements).toContainEqual(expect.objectContaining({
    type: 'use', name: 'Bread bag', quantity: -20, reason: exception.shortageReason, actor: 'chef', at: now, batch: number,
  }))
}, 30_000)

test('direct output consumes full planned runs once, even with a lower finished count', async () => {
  const { store, plan, bags } = await setup()
  const { number } = await plan()
  await bags(10)
  const { revision } = await store.inventory.read()
  const finish = (actor = 'chef') => store.batches.complete(number, 6, actor, 'Entry pending', revision)
  await expect(store.batches.complete(number, 6)).rejects.toMatchObject({ statusCode: 409 })
  expect((await store.batches.read()).plans[0].output).toBeUndefined()
  const [first, replay] = await Promise.all([finish(), finish()])
  expect(first).toEqual(replay)
  await expect(finish('owner')).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.batches.complete(number, 6, 'chef')).rejects.toMatchObject({ statusCode: 409 })
  expect(first.materialUse?.quantity).toBe(10)
  const { balances } = await store.inventory.read()
  expect(balances.find(row => row.name === 'Bread bag')).toMatchObject({ used: 20, onHand: -10 })
  expect(balances.find(row => row.name === 'Wheat flour')).toMatchObject({ used: 5000, onHand: -5000 })
}, 30_000)

test('two batches competing for the last packaging cannot both start by default', async () => {
  const { store, plan, bags } = await setup()
  await receiveBreadIngredients(store)
  const batches = await Promise.all([plan(), plan()])
  await bags(20)
  const results = await Promise.allSettled(batches.map(b => store.batches.schedule(b.number, start)))
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(r => r.status === 'rejected')?.reason).toMatchObject({ statusCode: 409 })
  const { balances } = await store.inventory.read()
  expect(balances.find(row => row.name === 'Bread bag')).toMatchObject({ used: 20, available: 0 })
  expect((await store.batches.read()).plans.filter(p => p.production)).toHaveLength(1)
}, 30_000)

test('resuming a pre-ledger production does not backfill ingredient use', async () => {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createBatches)
  const day = () => '2026-12-13'
  const batches = batchStore(db, day, () => new Date(now))
  // The old installation had production and yield data but no inventory tables.
  await insertBatch(db, {
    operationId: randomUUID(), fingerprint: 'legacy',
    snapshot: {
      ...bread, recipeRevision: 2, name: 'Bread', quantity: 5, manufactured: day(), days: 7,
      expiry: '2026-12-20', yieldUnits: 5, ingredients: [{ id: 'salt', name: 'Salt', grams: 10 }],
      production: { expectedReadyAt: '2026-12-13T11:00:00.000Z', revision: 1, startedAt: now, updatedAt: now },
    },
  })
  await batches.schedule(1, { expectedReadyAt: '2026-12-13T12:00Z', revision: 1 })
  const result = await batches.complete(1, 5)
  expect(result.output?.quantity).toBe(5)
  expect(result.materialUse).toBeUndefined()
}, 30_000)

test('a prior revision cannot authorize another terminal’s new ingredient shortage', async () => {
  const { store, plan, bags } = await setup(10)
  const batch = await plan()
  const other = await plan()
  for (const { name, grams } of batch.ingredients) {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: grams }, 'chef')
  }
  await bags(19)
  const shortageReason = 'New supplies just arrived'
  const inventoryRevision = (await store.inventory.read()).revision
  await store.batches.complete(other.number, 1, 'owner', 'One bag just arrived', inventoryRevision)
  const after = await store.inventory.read()
  const schedule = (revision: string) => store.batches.schedule(batch.number, { ...start, shortageReason, inventoryRevision: revision })
  await expect(schedule(inventoryRevision)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.batches.complete(batch.number, 10, 'chef', shortageReason, inventoryRevision)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.batches.complete(batch.number, 10, 'chef', shortageReason)).rejects.toMatchObject({ statusCode: 400 })
  expect(await store.inventory.read()).toEqual(after)
  expect((await store.batches.read()).plans.find(row => row.number === batch.number)).toEqual(batch)
  const saved = await schedule(after.revision)
  expect(await schedule(after.revision)).toEqual(saved)
  await expect(schedule(inventoryRevision)).rejects.toMatchObject({ statusCode: 409 })
}, 30_000)
