import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billReferenceKey, type BillLine } from '../../shared/materialBills'
import {
  checkSettlement, managedSettlementSchema, settlementInputSchema,
  type MaterialSettlement, type SettlementInput,
} from '../../shared/materialSettlement'
import { MaterialError, materialKey } from '../../shared/materials'
import { write } from './activity/context'
import { recordSupplierReturn, readInventory } from './inventory'
import { findInvoice } from './materialBillsRows'
import { tradingWindow } from './tradingDay'

type Reader = Pick<PgliteDatabase, 'select'>
type Writer = Pick<PgliteDatabase, 'select' | 'insert'>
type Return = Extract<MaterialSettlement, { action: 'return' }>

const settlements = pgTable('production_material_settlements', {
  sequence: serial().primaryKey(),
  id: text().unique().notNull(),
  billId: text('bill_id').notNull(),
  supplierKey: text('supplier_key').notNull(),
  refKind: text('ref_kind').notNull(),
  refKey: text('ref_key').notNull(),
  settlement: jsonb().$type<MaterialSettlement>().notNull(),
})

export const createMaterialSettlements = sql`
  CREATE TABLE IF NOT EXISTS production_material_settlements (
    sequence serial PRIMARY KEY, id text NOT NULL UNIQUE,
    bill_id text NOT NULL REFERENCES production_material_bills(id),
    supplier_key text NOT NULL, ref_kind text NOT NULL, ref_key text NOT NULL,
    settlement jsonb NOT NULL, UNIQUE (supplier_key, ref_kind, ref_key)
  )
`

export async function readMaterialSettlements(tx: Reader, billId?: string) {
  const rows = await tx.select({ settlement: settlements.settlement }).from(settlements)
    .where(billId ? eq(settlements.billId, billId) : undefined).orderBy(desc(settlements.sequence))
  return rows.map(row => row.settlement)
}

const managed = pgTable('managed_supplier_bills', { billId: text('bill_id').primaryKey() })
export const createManagedBills = sql`
  CREATE TABLE IF NOT EXISTS managed_supplier_bills (
    bill_id text PRIMARY KEY REFERENCES production_material_bills(id)
  )
`

export async function managedBillIds(tx: Reader, billId?: string) {
  const rows = await tx.select().from(managed).where(billId ? eq(managed.billId, billId) : undefined)
  return new Set(rows.map(row => row.billId))
}

export async function markManaged(tx: Writer, billId: string) {
  if (!await findInvoice(tx, billId, true)) throw new MaterialError('Choose an existing supplier bill.', 400)
  await tx.insert(managed).values({ billId }).onConflictDoNothing()
}

function validate(command: SettlementInput, actor: string, payable: boolean) {
  if (!actor.trim()) throw new MaterialError('Choose a staff account.', 400)
  const input = (payable ? managedSettlementSchema : settlementInputSchema).safeParse(command)
  if (!input.success) throw new MaterialError('Check the bill, date, reference, amount and reason.', 400)
  if (input.data.reason === undefined) delete input.data.reason
  return input.data
}

function replay(saved: MaterialSettlement, input: SettlementInput, actor: string, payable: boolean) {
  const { at, supplier, invoiceNumber } = saved
  const expected = { ...input, actor, at, supplier, invoiceNumber, ...(payable && { payable: true }) }
  if (!isDeepStrictEqual(saved, expected)) {
    throw new MaterialError('This settlement request was already used for a different entry.', 409)
  }
  return saved
}

async function loadBill(tx: Reader, input: SettlementInput, now: Date) {
  const bill = await findInvoice(tx, input.billId, true)
  if (!bill) throw new MaterialError('Choose an existing supplier bill.', 400)
  if (input.date < bill.invoiceDate || input.date > tradingWindow(now, '00:00').day) {
    throw new MaterialError('Choose a date from the invoice date through today.', 400)
  }
  return bill
}

async function post(tx: Writer, settlement: MaterialSettlement) {
  const row = {
    id: settlement.operationId, billId: settlement.billId, supplierKey: materialKey(settlement.supplier),
    refKind: settlement.action === 'payment' ? 'payment' : settlement.action === 'credit' && settlement.debit ? 'debit' : 'credit',
    refKey: billReferenceKey(settlement.reference), settlement,
  }
  const [saved] = await tx.insert(settlements).values(row).onConflictDoNothing().returning({ id: settlements.id })
  if (!saved) throw new MaterialError('This supplier reference was already recorded. Check the ledger.', 409)
}

async function removeStock(tx: Writer, entry: Return, line: BillLine) {
  const { actor, at, billId, quantity, receiptId, reason, reference } = entry
  const movement = {
    type: 'return' as const, kind: line.kind, name: line.name, quantity: -quantity, billId, actor, at,
    picks: [{ receiptId, quantity }], reason: reference + ' · ' + reason,
  }
  const fingerprint = createHash('sha256').update(JSON.stringify(entry)).digest('hex')
  await recordSupplierReturn(tx, entry.operationId, actor, fingerprint, movement)
}

async function settle(tx: Writer, input: SettlementInput, actor: string, now: Date, payable: boolean) {
  const [prior] = await tx.select().from(settlements).where(eq(settlements.id, input.operationId))
  if (prior) return replay(prior.settlement, input, actor, payable)
  const bill = await loadBill(tx, input, now)
  // The bill lock serializes this check against a simultaneous handoff to Books.
  if ((await managedBillIds(tx, input.billId)).has(input.billId) !== payable) {
    throw new MaterialError('Open Books → Payables to review this supplier invoice.', 409)
  }
  const rows = await readMaterialSettlements(tx, input.billId)
  const entry: MaterialSettlement = {
    ...input, actor, at: now.toISOString(), supplier: bill.supplier, invoiceNumber: bill.invoiceNumber,
    ...(payable && { payable: true }),
  }
  const view = input.action === 'return' ? await readInventory(tx, now, undefined, bill.siteId) : undefined
  const line = checkSettlement(bill, rows, entry, view)
  await post(tx, entry)
  if (entry.action === 'return' && line) await removeStock(tx, entry, line)
  return entry
}

export function settlePayable(tx: Writer, command: SettlementInput, actor: string, now: Date) {
  return settle(tx, validate(command, actor, true), actor, now, true)
}

export function materialSettlementStore(db: PgliteDatabase, clock: () => Date) {
  async function save(command: SettlementInput, actor: string) {
    const input = validate(command, actor, false)
    return write(db, tx => settle(tx, input, actor, clock(), false))
  }
  return { read: () => readMaterialSettlements(db), save }
}
