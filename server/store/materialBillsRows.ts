import { desc, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { MaterialBill } from '../../shared/materialBills'

export const bills = pgTable('production_material_bills', {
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
