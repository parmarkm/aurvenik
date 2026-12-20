import { desc, eq, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { ProcurementInput, ProcurementRecord } from '../../../shared/procurement'
import { readSupply } from '../supplyRows'
import { withDeliveries } from './deliveries'
export { orderBills } from '../materialBillsRows'

type Reader = Pick<PgliteDatabase, 'select'>

const events = pgTable('procurement_events', {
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

export async function readReceiving(tx: Reader) {
  const rows = await tx.select().from(events).orderBy(desc(events.number))
  const entries = await readSupply(tx)
  return { records: withDeliveries(rows.map(document), entries), entries }
}

export async function readProcurement(tx: Reader) {
  return (await readReceiving(tx)).records
}

export type ProcurementEvent = typeof events.$inferSelect

export async function previousDocument(tx: Reader, operationId: string) {
  const [prior] = await tx.select().from(events).where(eq(events.operationId, operationId))
  return prior
}

export async function appendDocument(tx: Pick<PgliteDatabase, 'insert'>, entry: typeof events.$inferInsert) {
  const [row] = await tx.insert(events).values(entry).returning()
  return document(row)
}
