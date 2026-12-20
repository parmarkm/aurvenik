import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { billBalance, returnableQuantity, type SettlementInput } from '../../shared/materialSettlement'
import { openStore } from './index'

const date = '2026-12-18'
const today = () => new Date('2026-12-18T18:29:59Z')
const midnight = () => new Date('2026-12-18T18:30:00Z')
const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }

async function fixture(dir?: string) {
  let clock = today
  const store = await openStore(dir, () => clock())
  if (!dir) onTestFinished(() => store.close())
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Packers', invoiceDate: date, invoiceNumber: 'PK/01',
    lines: [
      { code: 'PKG-0001', amount: 95, tax: 5, lot: 'A', quantity: 3, expiry: date },
      { code: 'PKG-0001', amount: 100, tax: 0, lot: 'B', quantity: 2 },
    ],
  }, 'chef')
  const base = { billId: bill.operationId, date, operationId: randomUUID(), reference: 'CN/001' }
  const returned = { ...base, action: 'return' as const, reason: 'Damaged seals', receiptId: bill.lines[0].receiptId,
    quantity: 2, amount: 67 }
  const save = (input: SettlementInput) => store.materialSettlements.save(input, 'owner')
  return { store, bill, base, returned, save, nextDay: () => { clock = midnight } }
}

async function checkReturnAudit(store: Awaited<ReturnType<typeof openStore>>, input: SettlementInput) {
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ action: 'Supplier return', actor: 'owner' }])
  expect(events[0].links).toContain(input.billId)
  expect(events[0].details).toContain('₹0.67')
}

test('only unheld units of the requested lot can leave, even when expired', async () => {
  const { store, returned, bill, save, nextDay } = await fixture()
  nextDay()
  const { revision } = await store.inventory.read()
  const { receiptId } = returned
  await store.inventory.save({
    operationId: randomUUID(), action: 'dispose', name: 'Bread bag', kind: 'packaging', receiptId,
    revision, reason: 'Torn bag', quantity: 1,
  }, 'chef')
  const before = await store.inventory.read()
  expect(returnableQuantity(before, receiptId)).toBe(2)
  await expect(save({ ...returned, receiptId: randomUUID() })).rejects.toMatchObject(invalid)
  await expect(save({ ...returned, quantity: 3, amount: 100 })).rejects.toMatchObject(conflict)
  await expect(save({ ...returned, amount: 66 })).rejects.toMatchObject(conflict)
  expect(await store.inventory.read()).toEqual(before)
  const [original, repeated] = await Promise.all([save(returned), save(returned)])
  expect(repeated).toEqual(original)
  expect(await store.materialSettlements.read()).toEqual([original])
  expect(await store.materialBills.read()).toEqual([bill])
  const after = await store.inventory.read()
  expect(after.balances[0]).toMatchObject({ received: 5, pending: 1, expired: 1, returned: 2, onHand: 3, available: 2 })
  expect(after.lots).toMatchObject([{ receiptId, remaining: 1 }, { remaining: 2 }])
  expect(after.movements[0]).toMatchObject({ type: 'return', quantity: -2, picks: [{ receiptId, quantity: 2 }] })
  await checkReturnAudit(store, returned)
}, 30_000)

test('distinct payments racing for the same balance cannot overpay or duplicate references', async () => {
  const { store, save, base, bill } = await fixture()
  const payment = { ...base, action: 'payment' as const, amount: 130, reference: 'UPI/007' }
  const before = await store.inventory.read()
  await expect(save({ ...payment, date: '2026-12-17' })).rejects.toMatchObject(invalid)
  await expect(save({ ...payment, date: '2026-12-19' })).rejects.toMatchObject(invalid)
  await expect(save({ ...payment, billId: randomUUID() })).rejects.toMatchObject(invalid)
  const other = { ...payment, operationId: randomUUID(), reference: 'UPI/008' }
  const results = await Promise.allSettled([save(payment), save(other)])
  expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1)
  const [saved] = await store.materialSettlements.read()
  const original = saved.operationId === payment.operationId ? payment : other
  expect(await save(original)).toEqual(saved)
  await expect(store.materialSettlements.save(original, 'chef')).rejects.toMatchObject(conflict)
  await expect(save({ ...original, amount: 30 })).rejects.toMatchObject(conflict)
  const duplicate = { ...original, operationId: randomUUID(), amount: 30, reference: saved.reference.replace('UPI', 'upi ') }
  await expect(save(duplicate)).rejects.toMatchObject(conflict)
  const credit = { ...base, operationId: randomUUID(), action: 'credit' as const, reason: 'Price correction', amount: 90 }
  await save(credit)
  await expect(save({ ...credit, operationId: randomUUID(), reference: 'CN/002', amount: 111 })).rejects.toMatchObject(conflict)
  const rows = await store.materialSettlements.read()
  expect(billBalance(bill, rows)).toEqual({ paid: 130, due: 0, credited: 90, credit: 20 })
  expect(await store.inventory.read()).toEqual(before)
}, 30_000)

test('supplier credit references span returns and price notes, and full credit never duplicates stock', async () => {
  const { store, bill, save, returned, base } = await fixture()
  await save({ ...base, operationId: randomUUID(), action: 'credit', reason: 'Price correction', amount: 160 })
  await expect(save({ ...returned, amount: 40 })).rejects.toMatchObject(conflict)
  const claim = { ...returned, reference: 'CN/002' }
  await expect(save(claim)).rejects.toMatchObject(conflict)
  const correct = { ...claim, amount: 40 }
  const other = { ...correct, operationId: randomUUID(), reference: 'CN/003' }
  const results = await Promise.allSettled([save(correct), save(other)])
  expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1)
  await save({ ...returned, operationId: randomUUID(), reference: 'CN/004', quantity: 1, amount: 0 })
  const rows = await store.materialSettlements.read()
  expect(billBalance(bill, rows)).toEqual({ paid: 0, due: 0, credited: 200, credit: 0 })
  expect((await store.inventory.read()).balances[0]).toMatchObject({ returned: 3, onHand: 2 })
}, 30_000)

test('a failed stock insert rolls back the credit, and the corrected retry survives restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-settlement-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const { store, returned } = await fixture(dir)
  const before = await store.inventory.read()
  await store.close()
  const client = new PGlite(dir)
  try {
    await client.exec(`ALTER TABLE production_inventory_entries
      ADD CONSTRAINT interrupt_return CHECK (effect->'movements'->0->>'quantity' != '-2')`)
  } finally { await client.close() }
  const interrupted = await openStore(dir, today)
  await expect(interrupted.materialSettlements.save(returned, 'owner')).rejects.toThrow()
  expect(await interrupted.materialSettlements.read()).toEqual([])
  expect(await interrupted.inventory.read()).toEqual(before)
  expect((await interrupted.activity.read({ search: returned.operationId })).events).toEqual([])
  const corrected = { ...returned, amount: 33, quantity: 1 }
  const saved = await interrupted.materialSettlements.save(corrected, 'owner')
  await interrupted.close()
  const reopened = await openStore(dir, midnight)
  onTestFinished(() => reopened.close())
  expect(await reopened.materialSettlements.save(corrected, 'owner')).toEqual(saved)
  expect(await reopened.materialSettlements.read()).toEqual([saved])
  expect((await reopened.inventory.read()).balances[0].returned).toBe(1)
}, 60_000)

test('a matched site invoice cannot drive a legacy return, even for zero credit', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-site-settlement-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const { store, returned } = await fixture(dir)
  await store.close()
  const client = new PGlite(dir)
  try {
    await client.exec(`UPDATE production_material_bills SET bill = bill || '{"matched":true}'::jsonb`)
  } finally { await client.close() }
  const reopened = await openStore(dir, today)
  onTestFinished(() => reopened.close())
  for (const amount of [0, returned.amount]) {
    await expect(reopened.materialSettlements.save({ ...returned, amount }, 'owner')).rejects.toThrow(/matched to site deliveries/)
  }
  expect(await reopened.materialSettlements.read()).toEqual([])
}, 60_000)
