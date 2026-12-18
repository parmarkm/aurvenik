import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { billInputSchema, billTotals, type BillInput } from '../../shared/materialBills'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const beforeMidnight = () => new Date('2026-12-18T18:29:59Z')
const midnight = () => new Date('2026-12-18T18:30:00Z')
const baker = 'baker'
const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }

function delivery(): BillInput {
  return {
    operationId: randomUUID(), supplier: 'Grains & Co', invoiceNumber: 'INV/001', invoiceDate: '2026-12-17',
    lines: [
      { code: 'FLOUR-M', quantity: 5000, amount: 14001, tax: 700, lot: 'AA', expiry: '2026-12-18' },
      { code: 'BAG-M', quantity: 30, amount: 6000, tax: 1080 },
      { code: 'FLOUR-M', quantity: 1050, amount: 3327, tax: 166, lot: 'AB', expiry: '2026-12-26' },
    ],
  }
}

async function fixture(dir?: string) {
  const store = await openStore(dir, beforeMidnight)
  if (!dir) onTestFinished(() => store.close())
  await store.materialCatalog.add({
    operationId: randomUUID(), name: 'Milled test flour', code: 'FLOUR-M', kind: 'ingredient', category: 'Flour',
    gtin: '4006381333931', hsn: '1101',
  }, baker)
  await store.materialCatalog.add({
    operationId: randomUUID(), name: 'Custom wrap', code: 'BAG-M', kind: 'packaging', category: 'Wraps',
  }, baker)
  return store
}

test('a supplier invoice sums paise per line and rejects unclear or unbounded entries', () => {
  const input = delivery()
  const [first] = input.lines
  expect(billTotals(input.lines)).toEqual({ subtotal: 23328, tax: 1946, total: 25274 })
  expect(billInputSchema.safeParse(input).success).toBe(true)
  for (const change of [
    { supplier: ' ' }, { invoiceNumber: '\tInv' }, { invoiceDate: '2026-02-29' }, { total: 1 },
    { lines: [] }, { lines: [first, { ...first, code: 'flour-m', lot: 'a a' }] },
    ...[{ amount: 4.5 }, { amount: 0 }, { quantity: 1.2 }, { tax: -1 }, { amount: Number.MAX_SAFE_INTEGER },
      { expiry: '2026-09-31' }, { receiptId: 'forged' }].map(line => ({ lines: [{ ...first, ...line }] })),
  ]) expect(billInputSchema.safeParse({ ...input, ...change }).success).toBe(false)
})

async function verifyHistory(store: Store, operationId: string) {
  const { events } = await store.activity.read({ search: operationId })
  expect(events.map(row => row.action)).toEqual([
    'Materials received', 'Materials received', 'Materials received', 'Purchase bill posted',
  ])
  expect(new Set(events.map(row => row.transactionId)).size).toBe(1)
  expect(new Set(events.map(row => row.actor))).toEqual(new Set([baker]))
}

async function verifyStock(store: Store, expired = 0) {
  const { balances, movements } = await store.inventory.read()
  expect(movements).toHaveLength(3)
  expect(balances).toMatchObject([
    { name: 'Milled test flour', received: 6050, used: 0, onHand: 6050, available: 6050 - expired },
    { name: 'Custom wrap', received: 30, used: 0, available: 30 },
  ])
  expect((await store.today()).count).toBe(0)
}

test('concurrent and restarted retries preserve one supplier bill and each receipt even after expiry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-bill-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const store = await fixture(dir)
  const input = delivery()
  const receive = () => store.materialBills.receive(input, baker)
  const [original, retry] = await Promise.all([receive(), receive()]).finally(() => store.close())
  expect(retry).toEqual(original)
  expect(original).toMatchObject({ ...input, total: 25274, receivedAt: beforeMidnight().toISOString(), receivedBy: baker })
  expect(new Set(original.lines.map(line => line.receiptId)).size).toBe(3)
  const reopened = await openStore(dir, midnight)
  onTestFinished(() => reopened.close())
  expect(original.lines[0]).toMatchObject({ gtin: '4006381333931', hsn: '1101' })
  await reopened.materialCatalog.update({ operationId: randomUUID(), code: 'FLOUR-M', version: 0 }, baker)
  expect(await reopened.materialBills.receive(input, baker)).toEqual(original)
  expect(await reopened.materialBills.read()).toEqual([original])
  await verifyStock(reopened, 5000)
  await verifyHistory(reopened, input.operationId)
  await expect(reopened.materialBills.receive(input, 'owner')).rejects.toMatchObject(conflict)
  await expect(reopened.materialBills.receive({ ...input, lines: input.lines.slice(1) }, baker)).rejects.toMatchObject(conflict)
}, 45_000)

test('supplier and invoice together prevent accidental duplicate stock, preserving punctuation and zeros', async () => {
  const store = await fixture()
  const duplicate = { ...delivery(), supplier: '  GRAINS  & co ', invoiceNumber: ' ｉｎｖ / 001 ' }
  const submit = (input: BillInput) => store.materialBills.receive(input, baker)
  const results = await Promise.allSettled([submit(delivery()), submit(duplicate)])
  expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(row => row.status === 'rejected')).toMatchObject({ reason: conflict })
  await verifyStock(store)
  await submit({ ...delivery(), supplier: 'Another supplier' })
  await submit({ ...delivery(), invoiceNumber: 'INV-001' })
  await submit({ ...delivery(), invoiceNumber: 'INV/1' })
  expect(await store.materialBills.read()).toHaveLength(4)
}, 30_000)

test('one bad line leaves the previous ledger intact and a corrected bill can still be received', async () => {
  const store = await fixture()
  const input = delivery()
  const [flour, bag] = input.lines
  await store.materials.receive({ operationId: randomUUID(), kind: 'packaging', name: 'Custom wrap', quantity: 5 }, baker)
  const before = await store.inventory.read()
  const submit = (change: Partial<BillInput>) => store.materialBills.receive({ ...input, ...change }, baker)
  await expect(submit({ invoiceDate: '2026-12-19' })).rejects.toMatchObject(invalid)
  await expect(submit({ lines: [flour, { ...bag, expiry: '2026-12-17' }] })).rejects.toMatchObject(conflict)
  await expect(submit({ lines: [flour, { ...bag, code: 'MISSING-SKU' }] })).rejects.toMatchObject(invalid)
  expect(await store.materialBills.read()).toEqual([])
  expect(await store.inventory.read()).toEqual(before)
  await submit({})
  expect((await store.inventory.read()).balances[1]).toMatchObject({ name: 'Custom wrap', available: 35 })
}, 30_000)

test('an insert failure on the second receipt rolls back the bill, stock and audit trail together', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-bill-rollback-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  await (await fixture(dir)).close()
  const client = new PGlite(dir)
  try {
    await client.exec(`ALTER TABLE production_material_receipts
      ADD CONSTRAINT interrupt_second_line CHECK ((receipt->>'name') != 'Custom wrap')`)
  } finally { await client.close() }
  const store = await openStore(dir, beforeMidnight)
  onTestFinished(() => store.close())
  const input = delivery()
  const before = await store.inventory.read()
  await expect(store.materialBills.receive(input, baker)).rejects.toThrow()
  expect(await store.materialBills.read()).toEqual([])
  expect(await store.inventory.read()).toEqual(before)
  expect((await store.activity.read({ search: input.operationId })).events).toEqual([])
  const corrected = { ...input, lines: [input.lines[0]] }
  expect(await store.materialBills.receive(corrected, baker)).toMatchObject(corrected)
}, 45_000)
