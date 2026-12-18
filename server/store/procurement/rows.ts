import { desc, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { ProcurementInput, ProcurementRecord } from '../../../shared/procurement'
import { bills } from '../materialBillsRows'

type Reader = Pick<PgliteDatabase, 'select'>

export const events = pgTable('procurement_events', {
  number: serial().primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  actor: text().notNull(),
  createdAt: text('created_at').notNull(),
  input: jsonb().$type<ProcurementInput>().notNull(),
})

export const createProcurement = sql`
  CREATE TABLE IF NOT EXISTS procurement_events (
    number serial PRIMARY KEY, operation_id text NOT NULL UNIQUE,
    actor text NOT NULL, created_at text NOT NULL, input jsonb NOT NULL
  )
`

// A receipt and a close must not both pass a stale check on the same open order.
// This short, transaction-scoped lock also covers concurrent first supplier entries.
export const lockProcurement = sql`LOCK TABLE procurement_events IN SHARE ROW EXCLUSIVE MODE`

export function document(row: typeof events.$inferSelect): ProcurementRecord {
  return { ...row.input, actor: row.actor, createdAt: row.createdAt, number: row.number }
}

export async function readProcurement(tx: Reader) {
  const rows = await tx.select().from(events).orderBy(desc(events.number))
  return rows.map(document)
}

export async function orderBills(tx: Reader, orderId: string) {
  const rows = await tx.select({ bill: bills.bill }).from(bills).where(sql`${bills.bill}->>'orderId' = ${orderId}`)
  return rows.map(row => row.bill)
}
