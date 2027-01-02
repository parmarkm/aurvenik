import { eq, sql } from 'drizzle-orm'
import { integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { Reader, Writer } from './rows'

const handovers = pgTable('preorder_handovers', {
  id: text('operation_id').primaryKey(),
  booking: text('booking_id').notNull().unique(),
  issue: text('issue_id').notNull().unique(),
  company: text('company_id').notNull(),
  outlet: text('outlet_id').notNull(),
  reference: integer().notNull(),
  receipt: integer().notNull(),
  actor: text().notNull(),
  proof: text().notNull(),
  at: text().notNull(),
})

export const createHandovers = sql`
  CREATE TABLE IF NOT EXISTS preorder_handovers (
    operation_id text PRIMARY KEY,
    booking_id text UNIQUE NOT NULL REFERENCES company_billing(operation_id),
    issue_id text UNIQUE NOT NULL REFERENCES company_billing(operation_id),
    company_id text NOT NULL, outlet_id text NOT NULL,
    reference integer NOT NULL CHECK (reference > 0), receipt integer NOT NULL CHECK (receipt > 0),
    actor text NOT NULL, proof text NOT NULL, at text NOT NULL
  )
`

export async function recordedAt(tx: Reader, booking: string) {
  const [saved] = await tx.select({ at: handovers.at }).from(handovers).where(eq(handovers.booking, booking))
  return saved?.at
}

export async function priorHandover(tx: Reader, id: string) {
  const [saved] = await tx.select().from(handovers).where(eq(handovers.id, id))
  return saved
}

export async function appendHandover(tx: Writer, row: typeof handovers.$inferInsert) {
  await tx.insert(handovers).values(row)
  const details = 'B' + row.reference + ' · Receipt #' + row.receipt
  await tx.execute(sql`SELECT record_site_activity('Pre-order handover', ${details}::text,
    ARRAY[${row.id}, ${row.booking}, ${row.issue}, ${'Receipt #' + row.receipt}]::text[],
    ${row.actor}::text, ${row.outlet}::text)`)
}
