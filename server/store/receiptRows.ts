import { asc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { MaterialReceipt } from '../../shared/materials'

const receipts = pgTable('production_material_receipts', {
  id: text().primaryKey(),
  receipt: jsonb().$type<MaterialReceipt>().notNull(),
})
export const createMaterials = sql`CREATE TABLE IF NOT EXISTS production_material_receipts (id text PRIMARY KEY, receipt jsonb NOT NULL)`

export const receiptMaterials = sql`SELECT receipt->>'kind', receipt->>'name' FROM ${receipts}`

export async function findReceipt(tx: Pick<PgliteDatabase, 'select'>, id: string) {
  const [row] = await tx.select().from(receipts).where(eq(receipts.id, id))
  return row?.receipt
}

export async function insertReceipt(tx: Pick<PgliteDatabase, 'insert'>, receipt: MaterialReceipt) {
  await tx.insert(receipts).values({ id: receipt.operationId, receipt })
}

export async function readReceipts(db: Pick<PgliteDatabase, 'select'>) {
  const rows = await db.select().from(receipts).orderBy(asc(receipts.id))
  return rows.map(row => row.receipt)
}

export async function receiveInvoiceLines(tx: Pick<PgliteDatabase, 'insert'>, lines: (typeof receipts.$inferInsert)[]) {
  await tx.insert(receipts).values(lines)
}
