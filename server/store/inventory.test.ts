import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, test } from 'vitest'
import type { InventoryView, MaterialNeed } from '../../shared/inventory'
import { createSupply } from './supplyRows'
import { createInventory, consume, inventoryStore } from './inventory'
import { createMaterials, materialsStore } from './materials'

const at = '2026-12-14T07:15:00.000Z'
const clock = () => new Date(at)
const flour = { kind: 'ingredient', name: 'Wheat Flour' } as const
const packets = { kind: 'packaging', name: 'Wheat Flour' } as const

async function fixture() {
  const client = new PGlite()
  const db = drizzle(client)
  await db.execute(createMaterials)
  await db.execute(createInventory)
  await db.execute(createSupply)
  const { read, save } = inventoryStore(db, clock)
  const { receive } = materialsStore(db, clock)
  const delivery = (line: MaterialNeed) => receive({ ...line, operationId: randomUUID() }, 'chef')
  const use = (batch: number, items: MaterialNeed[], reason?: string, actor = 'chef', revision?: string) =>
    db.transaction(tx => consume(tx, batch, items, reason, actor, at, revision))
  return { db, read, save, delivery, use, close: () => client.close() }
}

function report(view: InventoryView, quantity: number, action: 'count' | 'dispose' = 'count') {
  return { ...flour, operationId: randomUUID(), action, quantity, reason: 'Night check', revision: view.revision }
}

function review(view: InventoryView, action: 'approve' | 'reject') {
  return { operationId: randomUUID(), reportId: view.reviews[0].operationId, action, revision: view.revision }
}

test('a batch charges ingredients and packaging once even when retried concurrently', async () => {
  const { read, use, delivery, close } = await fixture()
  try {
    await delivery({ ...flour, quantity: 500 })
    await delivery({ ...packets, quantity: 20 })
    const needs: MaterialNeed[] = [{ kind: 'ingredient', name: 'wheat FLOUR', quantity: 350 }, { ...packets, quantity: 12 }]
    await Promise.all([use(1, needs), use(1, needs)])
    const view = await read()
    expect(view.balances).toMatchObject([
      { kind: 'ingredient', received: 500, used: 350, onHand: 150, available: 150 },
      { kind: 'packaging', received: 20, used: 12, onHand: 8, available: 8 },
    ])
    expect(view.movements).toHaveLength(4)
    expect(view.movements).toContainEqual({ ...needs[0], quantity: -350, type: 'use', actor: 'chef', batch: 1, at })
    await expect(use(1, needs, undefined, 'owner')).rejects.toMatchObject({ statusCode: 409 })
    await expect(use(1, needs.slice(1))).rejects.toMatchObject({ statusCode: 409 })
    await expect(read()).resolves.toEqual(view)
  } finally { await close() }
}, 30_000)

test('competing batches cannot silently create a shortage and failures leave no partial deductions', async () => {
  const { db, read, use, delivery, close } = await fixture()
  try {
    await delivery({ ...flour, quantity: 500 })
    const items = [{ ...flour, quantity: 450 }]
    await expect(db.transaction(async tx => {
      await consume(tx, 1, items, undefined, 'chef', at)
      throw new Error('failed to start')
    })).rejects.toThrow('failed to start')
    const results = await Promise.allSettled([use(1, items), use(2, items)])
    expect(results.map(row => row.status).sort()).toEqual(['fulfilled', 'rejected'])
    const unchanged = await read()
    await expect(use(3, [{ ...flour, quantity: 20 }, { ...packets, quantity: 5 }], ' ')).rejects.toMatchObject({ statusCode: 409 })
    await expect(read()).resolves.toEqual(unchanged)
    const accept = () => use(3, items, 'Delivery received, not entered yet', 'chef', unchanged.revision)
    await accept()
    await accept()
    const view = await read()
    expect(view.balances[0]).toMatchObject({ used: 900, onHand: -400, available: -400 })
    expect(view.movements[0]).toMatchObject({ reason: 'Delivery received, not entered yet', batch: 3 })
  } finally { await close() }
}, 30_000)

async function countWithRetry({ read, save }: Awaited<ReturnType<typeof fixture>>) {
  const input = report(await read(), 300)
  const [original, retry] = await Promise.all([save(input, 'chef'), save(input, 'chef')])
  expect(original).toEqual(retry)
  const view = await read()
  expect(view.balances[0]).toMatchObject({ pending: 200, onHand: 500, available: 300 })
  expect(view.reviews).toMatchObject([{ actor: 'chef', expected: 500, quantity: 300, at, status: 'pending' }])
  await expect(save(input, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  await expect(save({ ...input, quantity: 400 }, 'chef')).rejects.toMatchObject({ statusCode: 409 })
  await expect(save(report(view, 350), 'chef')).rejects.toThrow('awaiting review')
  return { input, original, view }
}

test('counting holds missing stock and approval preserves deliveries and usage since the report', async () => {
  const store = await fixture()
  const { read, save, delivery, use, close } = store
  try {
    await delivery({ ...flour, quantity: 500 })
    const { input, original, view } = await countWithRetry(store)
    await expect(use(1, [{ ...flour, quantity: 301 }])).rejects.toMatchObject({ statusCode: 409 })
    await use(1, [{ ...flour, quantity: 100 }])
    await delivery({ ...flour, quantity: 75 })
    await expect(save(review(view, 'approve'), 'owner')).rejects.toThrow('Stock changed')
    const decision = review(await read(), 'approve')
    const accepted = await save(decision, 'owner')
    const approved = await read()
    expect(approved.balances[0]).toMatchObject({ pending: 0, adjusted: -200, onHand: 275, available: 275 })
    expect(approved.reviews[0]).toMatchObject({ status: 'approved', reviewer: 'owner', reviewedAt: at })
    await expect(save(decision, 'owner')).resolves.toEqual(accepted)
    await expect(save(input, 'chef')).resolves.toEqual(original)
    await expect(read()).resolves.toEqual(approved)
    await expect(save(review(approved, 'reject'), 'owner')).rejects.toThrow('already been reviewed')
  } finally { await close() }
}, 30_000)

test('a rejected disposal releases held stock and an approved disposal deducts it exactly once', async () => {
  const { read, save, delivery, close } = await fixture()
  try {
    await delivery({ ...flour, quantity: 100 })
    const initial = await read()
    await expect(save(report(initial, 110, 'dispose'), 'chef')).rejects.toThrow('available stock')
    await expect(save(report(initial, 0, 'dispose'), 'chef')).rejects.toMatchObject({ statusCode: 400 })
    await save(report(initial, 20, 'dispose'), 'chef')
    const first = await read()
    expect(first.balances[0]).toMatchObject({ onHand: 100, pending: 20, available: 80, disposed: 0 })
    await save(review(first, 'reject'), 'owner')
    const rejected = await read()
    expect(rejected.balances[0]).toMatchObject({ onHand: 100, pending: 0, available: 100 })
    await save(report(rejected, 30, 'dispose'), 'chef')
    const decision = review(await read(), 'approve')
    const [original, duplicate] = await Promise.all([save(decision, 'owner'), save(decision, 'owner')])
    expect(duplicate).toEqual(original)
    const view = await read()
    expect(view.balances[0]).toMatchObject({ onHand: 70, pending: 0, available: 70, disposed: 30 })
    expect(view.movements).toHaveLength(2)
    expect(view.movements[0]).toMatchObject({ quantity: -30, actor: 'owner', type: 'disposal', reason: 'Night check' })
  } finally { await close() }
}, 30_000)
