import { desc, eq, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { MaterialBill } from '../../shared/materialBills'

const bills = pgTable('production_material_bills', {
  id: text().primaryKey(),
  supplierKey: text('supplier_key').notNull(),
  invoiceKey: text('invoice_key').notNull(),
  bill: jsonb().$type<MaterialBill>().notNull(),
})

export const createMaterialBills = sql`
  CREATE TABLE IF NOT EXISTS production_material_bills (
    id text PRIMARY KEY, supplier_key text NOT NULL, invoice_key text NOT NULL,
    bill jsonb NOT NULL, UNIQUE (supplier_key, invoice_key)
  )
`

export async function readMaterialBills(tx: Pick<PgliteDatabase, 'select'>): Promise<MaterialBill[]> {
  const rows = await tx.select({ bill: bills.bill }).from(bills)
    .orderBy(desc(sql`${bills.bill}->>'receivedAt'`), desc(bills.id))
  return rows.map(row => row.bill)
}

export function readMaterialBillTotals(db: Pick<PgliteDatabase, 'select'>) {
  return db.select({
    supplier: sql<string>`${bills.bill}->>'supplier'`,
    invoiceNumber: sql<string>`${bills.bill}->>'invoiceNumber'`,
    invoiceDate: sql<string>`${bills.bill}->>'invoiceDate'`,
    total: sql`${bills.bill}->>'total'`.mapWith(Number),
  }).from(bills).orderBy(desc(sql`${bills.bill}->>'invoiceDate'`), desc(bills.id))
}

type Reader = Pick<PgliteDatabase, 'select'>

export async function findInvoice(tx: Reader, id: string, lock = false) {
  const query = tx.select({ bill: bills.bill }).from(bills).where(eq(bills.id, id))
  const [row] = await (lock ? query.for('update') : query)
  return row?.bill
}

export async function insertInvoice(tx: Pick<PgliteDatabase, 'insert'>, row: typeof bills.$inferInsert) {
  const [saved] = await tx.insert(bills).values(row).onConflictDoNothing().returning({ id: bills.id })
  return !!saved
}

export async function orderBills(tx: Reader, orderId: string) {
  const rows = await tx.select({ bill: bills.bill }).from(bills).where(sql`${bills.bill}->>'orderId' = ${orderId}`)
  return rows.map(row => row.bill)
}
