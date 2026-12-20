import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { MaterialBill } from '../../shared/materialBills'
import { billBalance, type SettlementInput } from '../../shared/materialSettlement'
import { readInventory } from './inventory'
import { insertInvoice } from './materialBillsRows'
import { initializeMaterials } from './materialServices'
import { managedBillIds, markManaged, materialSettlementStore, settlePayable } from './materialSettlements'
import { appendSupply } from './supplyRows'
import { supplyLots } from './supplyStock'

const date = '2026-12-20'
const now = new Date(date + 'T10:00Z')
const at = now.toISOString()
const siteId = randomUUID()
const receiptId = randomUUID()
const actor = 'test-owner'
const supplier = 'Sample'
const material = { kind: 'ingredient', name: 'Flour' } as const
const code = 'ING-0001'

async function invoice(db: PgliteDatabase, invoiceNumber: string, revision: number) {
  const bill: MaterialBill = {
    matched: true, siteId, operationId: randomUUID(), invoiceNumber, supplier, invoiceDate: date,
    receivedAt: at, receivedBy: actor, total: 117, tax: 17, subtotal: 100,
    lines: [{ ...material, code, receiptId, amount: 100, tax: 17, quantity: 1.5 }],
  }
  const match = { receiptId, quantity: 1500, base: 100, discount: 0, freight: 0, cgst: 0, sgst: 0, igst: 17, cess: 0 }
  await appendSupply(db, {
    operationId: bill.operationId, revision, actor, siteId, at, bill,
    change: { action: 'invoice', supplier, invoiceNumber, invoiceDate: date, lines: [match] },
  })
  await insertInvoice(db, { id: bill.operationId, supplierKey: supplier, invoiceKey: invoiceNumber, bill })
  return bill
}

async function practice() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await initializeMaterials(db)
  await appendSupply(db, {
    siteId, operationId: receiptId, actor, at, revision: 1, ...material,
    change: { action: 'delivery', date, reference: 'DN', accepted: 3000, damaged: 0, lot: 'F', supplier, code },
  })
  const first = await invoice(db, 'A', 2)
  const second = await invoice(db, 'B', 3)
  const legacy = materialSettlementStore(db, () => now)
  const save = (command: SettlementInput, user = actor) => db.transaction(tx => settlePayable(tx, command, user, now))
  return { db, first, second, legacy, save }
}

function returned(bill: MaterialBill, quantity: number, amount: number) {
  return {
    billId: bill.operationId, receiptId, quantity, amount, action: 'return' as const,
    operationId: randomUUID(), reference: randomUUID(), reason: 'Sample', date,
  }
}

test('AP-07 site returns debit one invoice and one physical lot even after split charging and retries', async () => {
  const { db, first, second, save, legacy } = await practice()
  const input = returned(first, 0.5, 39)
  await expect(save(input)).rejects.toThrow(/Payables/)
  for (const bill of [first, second]) await db.transaction(tx => markManaged(tx, bill.operationId))
  await expect(save({ ...input, receiptId: randomUUID() })).rejects.toThrow(/delivery line/)
  await expect(save({ ...input, amount: 40 })).rejects.toThrow(/credit/)
  const [one, retry] = await Promise.all([save(input), save(input)])
  expect(one).toEqual(retry)
  await expect(save(input, 'different')).rejects.toThrow(/already used/)
  await save(returned(first, 1, 78))
  await expect(save(returned(first, 0.001, 0))).rejects.toThrow(/invoiced quantity/)
  expect(await supplyLots(db, now)).toMatchObject([{ remaining: 1500, available: 1500, unbilled: 0 }])
  await save(returned(second, 0.001, 0))
  expect(await supplyLots(db, now)).toMatchObject([{ remaining: 1499, available: 1499, unbilled: 0 }])
  expect((await readInventory(db, now, undefined, randomUUID())).movements).toHaveLength(0)
  expect((await readInventory(db, now, undefined, siteId)).balances[0].returned).toBe(1.501)
  const entries = await legacy.read()
  expect(entries).toHaveLength(3)
  expect(billBalance(first, entries).due).toBe(0)
  expect(billBalance(second, entries).due).toBe(117)
}, 90000)

test('AP-05,06,11 restrict legacy writes after posting, preserve previous retries, roll back a managed operation', async () => {
  const { db, first, save, legacy } = await practice()
  const billId = first.operationId
  const payment = { billId, date, action: 'payment' as const, reference: 'P001', operationId: randomUUID(), amount: 50 }
  const initial = await legacy.save(payment, actor)
  await db.transaction(tx => markManaged(tx, billId))
  expect(await managedBillIds(db)).toEqual(new Set([billId]))
  expect(await legacy.save(payment, actor)).toEqual(initial)
  await expect(legacy.save({ ...payment, operationId: randomUUID() }, actor)).rejects.toThrow(/Payables/)
  const debit = { ...payment, action: 'credit' as const, debit: true as const, operationId: randomUUID(), reason: 'Surcharge' }
  await expect(legacy.save(debit, actor)).rejects.toThrow()
  await save(debit)
  expect(billBalance(first, await legacy.read())).toMatchObject({ paid: 50, due: 117, credited: -50 })
  const operation = returned(first, 0.5, 39)
  await expect(db.transaction(async tx => {
    await settlePayable(tx, operation, actor, now)
    throw new Error('Simulated journal failure')
  })).rejects.toThrow(/journal/)
  expect(await legacy.read()).toHaveLength(2)
  expect(await supplyLots(db, now)).toMatchObject([{ remaining: 3000 }])
  expect(await save(operation)).toMatchObject({ actor, payable: true })
}, 90000)
