import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billReferenceKey, type BillLine, type MaterialBill } from '../../shared/materialBills'
import {
  availableCredit, billBalance, returnableQuantity, returnCredit, settlementInputSchema,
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

function validate(command: SettlementInput, actor: string) {
  if (!actor.trim()) throw new MaterialError('Choose a staff account.', 400)
  const input = settlementInputSchema.safeParse(command)
  if (!input.success) throw new MaterialError('Check the bill, date, reference, amount and reason.', 400)
  if (input.data.reason === undefined) delete input.data.reason
  return input.data
}

function replay(saved: MaterialSettlement, input: SettlementInput, actor: string) {
  const { at, supplier, invoiceNumber } = saved
  if (!isDeepStrictEqual(saved, { ...input, actor, at, supplier, invoiceNumber })) {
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

function validateAmount(input: SettlementInput, bill: MaterialBill, rows: MaterialSettlement[]) {
  if (input.action === 'payment' && input.amount > billBalance(bill, rows).due) {
    throw new MaterialError('Payment exceeds the outstanding balance. Refresh the bill.', 409)
  }
  if (input.action === 'credit' && input.amount > availableCredit(bill, rows)) {
    throw new MaterialError('Total credits cannot exceed the original bill. Refresh the bill.', 409)
  }
}

async function checkLot(tx: Reader, entry: Return, bill: MaterialBill, rows: MaterialSettlement[], now: Date) {
  if (bill.matched) throw new MaterialError('Stock returns are unavailable on invoices matched to site deliveries.', 409)
  const line = bill.lines.find(item => item.receiptId === entry.receiptId)
  if (!line) throw new MaterialError('Choose a delivery line on this bill.', 400)
  if (entry.quantity > returnableQuantity(await readInventory(tx, now), entry.receiptId)) {
    throw new MaterialError('This lot has less unheld stock than requested. Refresh Materials.', 409)
  }
  if (entry.amount !== returnCredit(line, entry.quantity, rows, bill)) {
    throw new MaterialError('Review the tax-inclusive return credit and try again.', 409)
  }
  return line
}

async function post(tx: Writer, settlement: MaterialSettlement) {
  const row = {
    id: settlement.operationId, billId: settlement.billId, supplierKey: materialKey(settlement.supplier),
    refKind: settlement.action === 'payment' ? 'payment' : 'credit',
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

export function materialSettlementStore(db: PgliteDatabase, clock: () => Date) {
  async function save(command: SettlementInput, actor: string) {
    const input = validate(command, actor)
    return write(db, async tx => {
      const [prior] = await tx.select().from(settlements).where(eq(settlements.id, input.operationId))
      if (prior) return replay(prior.settlement, input, actor)
      const now = clock()
      const bill = await loadBill(tx, input, now)
      const rows = await readMaterialSettlements(tx, input.billId)
      validateAmount(input, bill, rows)
      const entry = { ...input, actor, at: now.toISOString(), supplier: bill.supplier, invoiceNumber: bill.invoiceNumber }
      const line = entry.action === 'return' ? await checkLot(tx, entry, bill, rows, now) : undefined
      await post(tx, entry)
      if (entry.action === 'return' && line) await removeStock(tx, entry, line)
      return entry
    })
  }
  return { read: () => readMaterialSettlements(db), save }
}
