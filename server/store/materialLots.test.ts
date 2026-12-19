import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { InventoryView } from '../../shared/inventory'
import { openBakeryFixture } from '../../tests/bakery-store'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-18'
const tomorrow = '2026-12-19'
const morning = () => new Date(day + 'T11:00:00+05:30')
const midnight = () => new Date(tomorrow + 'T00:00:00+05:30')
const bread = { productId: 'bread', menuRevision: 0 }
const bag = { name: 'Bread bag', kind: 'packaging' as const }
const unit = (quantity: number) => ({ operationId: randomUUID(), quantity })

async function fixture(dir?: string) {
  const store = await openBakeryFixture(dir, morning)
  if (!dir) onTestFinished(() => store.close())
  const packaging = [{ name: bag.name, units: 1 }]
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'packaging', packaging } })
  return store
}

async function receive(store: Store, lot: string, quantity: number, expiry: string) {
  const item = (await store.materialCatalog.read()).find(row => row.name === bag.name)!
  const lines = [{ code: item.code, quantity, amount: 4500, tax: 10, lot, expiry }]
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Supplies', invoiceDate: day, invoiceNumber: lot, lines,
  }, 'chef')
  return bill.lines[0]
}

async function plan(store: Store, quantity: number, manufactured = day) {
  const row = await store.batches.save({ ...bread, ...unit(quantity), recipeRevision: 2, manufactured, days: 1 })
  return (review?: InventoryView) => store.batches.complete(row.number, {
    quantity, ...(review && { shortageReason: 'External stock pending', inventoryRevision: review.revision }),
  }, 'chef')
}

function report(view: InventoryView, action: 'count' | 'dispose', quantity: number) {
  return { ...bag, ...unit(quantity), action, revision: view.revision, reason: 'Stock check' }
}

async function approve(store: Store) {
  const { revision, reviews } = await store.inventory.read()
  const decision = { revision, operationId: randomUUID(), action: 'approve' as const, reportId: reviews[0].operationId }
  const submit = () => store.inventory.save(decision, 'owner')
  await Promise.all([submit(), submit()])
  return store.inventory.read()
}

async function checkExpired(store: Store, before: InventoryView) {
  const expired = await store.inventory.read()
  expect(expired.revision).not.toBe(before.revision)
  expect(expired.balances.find(row => row.name === bag.name)).toMatchObject({ onHand: 8, expired: 3, available: 5 })
  await expect(store.inventory.save(report(before, 'dispose', 3), 'chef')).rejects.toThrow('Stock changed')
  const over = await plan(store, 6, tomorrow)
  await expect(over()).rejects.toThrow('expired')
  await expect(over(expired)).rejects.toThrow('expired')
  expect(await store.inventory.read()).toEqual(expired)
  await store.inventory.save(report(expired, 'dispose', 3), 'chef')
  const held = await store.inventory.read()
  expect(held.balances.find(row => row.name === bag.name)).toMatchObject({ onHand: 8, expired: 3, pending: 3, available: 5 })
  await (await plan(store, 5, tomorrow))()
  return approve(store)
}

test('earliest expiry wins at the same clock time, surviving restart, midnight and approved disposal', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-lot-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const store = await fixture(dir)
  const later = await receive(store, 'Future', 5, tomorrow)
  const earlier = await receive(store, 'Soon', 7, day)
  const produce = await plan(store, 4)
  const [first, replay] = await Promise.all([produce(), produce()])
  expect(replay).toEqual(first)
  const before = await store.inventory.read()
  expect(before.movements.find(m => m.kind === 'packaging' && m.type === 'use')?.picks).toEqual([{ receiptId: earlier.receiptId, quantity: 4 }])
  await store.close()
  const reopened = await openStore(dir, midnight)
  onTestFinished(() => reopened.close())
  const end = await checkExpired(reopened, before)
  const uses = end.movements.filter(m => m.kind === 'packaging' && m.type === 'use')
  expect(uses).toHaveLength(2)
  expect(uses[0].picks).toEqual([{ receiptId: later.receiptId, quantity: 5 }])
  const disposal = end.movements.find(m => m.type === 'disposal')
  expect(disposal?.picks).toEqual([{ receiptId: earlier.receiptId, quantity: 3 }])
  expect(end.balances.find(row => row.name === bag.name)).toMatchObject({ received: 12, used: 9, disposed: 3, onHand: 0, pending: 0, available: 0 })
}, 45_000)

test('a negative count holds the original lot before a fresh delivery and only approves that variance', async () => {
  const store = await fixture()
  const original = await receive(store, 'Original', 10, tomorrow)
  await store.inventory.save(report(await store.inventory.read(), 'count', 6), 'chef')
  const fresh = await receive(store, 'Fresh', 2, day)
  await (await plan(store, 4))()
  const view = await approve(store)
  expect(view.movements.find(row => row.kind === 'packaging' && row.type === 'use')?.picks).toEqual([
    { receiptId: fresh.receiptId, quantity: 2 }, { receiptId: original.receiptId, quantity: 2 },
  ])
  expect(view.movements.find(row => row.type === 'adjustment')?.picks).toEqual([{ receiptId: original.receiptId, quantity: 4 }])
  expect(view.balances.find(row => row.name === bag.name)).toMatchObject({ onHand: 4, available: 4, adjusted: -4 })
}, 30_000)

test('a prior shortfall offsets a bill once, preserving unlinked usage and legacy loose deliveries', async () => {
  const store = await fixture()
  const produce = await plan(store, 4)
  await produce(await store.inventory.read())
  const receipt = await receive(store, 'Arrived', 7, tomorrow)
  expect(receipt.priorDeficit).toBe(4)
  await store.materials.receive({ ...bag, ...unit(10) }, 'chef')
  await (await plan(store, 5))()
  const view = await store.inventory.read()
  expect(view.movements.find(row => row.kind === 'packaging' && row.batch === 1)?.picks).toBeUndefined()
  expect(view.movements.find(row => row.kind === 'packaging' && row.batch === 2)?.picks).toEqual([{ receiptId: receipt.receiptId, quantity: 3 }])
  expect(view.lots).toEqual([{ receiptId: receipt.receiptId, remaining: 0, expired: false }])
  expect(view.balances.find(row => row.name === bag.name)).toMatchObject({ available: 8, onHand: 8 })
}, 30_000)

test('a damaged lot can be isolated without holding another lot of the same material', async () => {
  const store = await fixture()
  const older = await receive(store, 'Older', 7, day)
  const newer = await receive(store, 'Newer', 4, tomorrow)
  const initial = await store.inventory.read()
  const dispose = { ...report(initial, 'dispose', 3), receiptId: newer.receiptId }
  const save = (input: typeof dispose) => store.inventory.save(input, 'chef')
  await expect(save({ ...dispose, quantity: 5 })).rejects.toThrow('supplier lot')
  await expect(save({ ...dispose, receiptId: randomUUID() })).rejects.toThrow('supplier lot')
  expect(await store.inventory.read()).toEqual(initial)
  const held = await save(dispose)
  expect(held?.heldPicks).toEqual([{ receiptId: newer.receiptId, quantity: 3 }])
  expect(await save(dispose)).toEqual(held)
  await (await plan(store, 7))()
  const final = await approve(store)
  expect(final.lots).toEqual([
    { receiptId: older.receiptId, remaining: 0, expired: false },
    { receiptId: newer.receiptId, remaining: 1, expired: false },
  ])
  expect(final.balances.find(row => row.name === bag.name)).toMatchObject({ onHand: 1, used: 7, disposed: 3 })
}, 30_000)
