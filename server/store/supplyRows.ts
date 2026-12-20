import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { SupplyEntry } from '../../shared/supply'

const events = pgTable('site_supply_events', {
  sequence: serial().primaryKey(),
  operationId: text('operation_id').unique().notNull(),
  entry: jsonb().$type<SupplyEntry>().notNull(),
  data: text(),
})

export const createSupply = sql`
  CREATE TABLE IF NOT EXISTS site_supply_events (
    sequence serial PRIMARY KEY, operation_id text NOT NULL UNIQUE, entry jsonb NOT NULL, data text,
    CHECK (entry->>'operationId' = operation_id AND (entry->>'revision')::int > 0),
    CHECK (entry#>>'{change,action}' IN ('spec','delivery','invoice','issue','reconcile')),
    CHECK ((entry->'evidence' IS NULL) = (data IS NULL))
  )
`

type Reader = Pick<PgliteDatabase, 'select'>

export async function readSupply(tx: Reader) {
  const rows = await tx.select({ entry: events.entry }).from(events).orderBy(events.sequence)
  return rows.map(row => row.entry)
}

export async function appendSupply(tx: Pick<PgliteDatabase, 'insert'>, entry: SupplyEntry, data?: string) {
  await tx.insert(events).values({ operationId: entry.operationId, entry, data })
}

export async function hasSupply(tx: Reader, operationId: string) {
  const [row] = await tx.select({ id: events.operationId }).from(events).where(eq(events.operationId, operationId))
  return !!row
}

export async function supplyFile(tx: Reader, operationId: string) {
  const [file] = await tx.select({ data: events.data }).from(events).where(eq(events.operationId, operationId))
  return file?.data ?? undefined
}

export function billedQuantities(entries: SupplyEntry[]) {
  const totals = new Map<string, number>()
  for (const { change } of entries) {
    if (change.action !== 'invoice') continue
    for (const { receiptId, quantity } of change.lines) {
      totals.set(receiptId, (totals.get(receiptId) ?? 0) + quantity)
    }
  }
  return totals
}
