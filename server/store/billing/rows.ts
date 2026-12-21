import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { BillApproval, BillEntry } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'

export type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>
export type Writer = Reader & Pick<PgliteDatabase, 'insert' | 'execute' | 'update'>

const events = pgTable('company_billing', {
  id: text('operation_id').primaryKey(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  proof: text().notNull(),
  receipt: integer('receipt_number'),
  entry: jsonb().$type<BillEntry>().notNull(),
})

export const createBilling = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS company_billing (
      operation_id text PRIMARY KEY, company_id text NOT NULL,
      revision integer NOT NULL CHECK (revision > 0), proof text NOT NULL,
      receipt_number integer UNIQUE, entry jsonb NOT NULL, UNIQUE (company_id, revision),
      CHECK (entry->>'id' = operation_id AND entry->>'companyId' = company_id),
      CHECK ((entry->>'revision')::int = revision AND entry ? 'change'),
      CHECK ((entry->>'receipt')::int IS NOT DISTINCT FROM receipt_number)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS billing_series ON company_billing
      ((entry#>>'{document,result,registration,gstin}'), (entry#>>'{document,number}'))
      WHERE entry ? 'document';
  END $$
`

export const lockBilling = sql`LOCK TABLE company_billing IN SHARE ROW EXCLUSIVE MODE`

export async function history(tx: Reader, companyId: string) {
  const rows = await tx.select({ entry: events.entry }).from(events)
    .where(eq(events.companyId, companyId)).orderBy(events.revision)
  return rows.map(row => row.entry)
}

export async function replay(tx: Reader, input: BillApproval, actor: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, input.id))
  if (!row) return
  const { entry, proof } = row
  const { id, companyId, revision, change } = entry
  const original = { id, companyId, revision: revision - 1, change, proof }
  if (entry.actor !== actor || !isDeepStrictEqual(original, JSON.parse(JSON.stringify(input)))) {
    throw new CompanyError('This approval belongs to another billing proposal or operator.', 409)
  }
  return entry
}

export async function append(tx: Writer, entry: BillEntry, proof: string) {
  const { id, companyId, revision, receipt } = entry
  const [saved] = await tx.insert(events).values({ id, companyId, revision, entry, proof, receipt })
    .returning({ entry: events.entry })
  return saved.entry
}

export async function readDocument(tx: Writer, id: string, actor: string, companyId: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, id))
  if (row?.companyId !== companyId || !row.entry.document) throw new CompanyError('Choose an issued document.', 400)
  await tx.execute(sql`SELECT record_activity('Billing access', 'Document review', ARRAY[]::text[], ${actor}::text)`)
  return row.entry.document
}
