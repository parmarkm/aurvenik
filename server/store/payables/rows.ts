import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { PayableError, type PayableEntry, type PayableInput } from '../../../shared/payables'

export type Reader = Pick<PgliteDatabase, 'select'>
export type Writer = Pick<PgliteDatabase, 'select' | 'insert' | 'execute'>

const events = pgTable('company_payables', {
  operationId: text('operation_id').primaryKey(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  entry: jsonb().$type<PayableEntry>().notNull(),
})

export const createPayables = sql`
  CREATE TABLE IF NOT EXISTS company_payables (
    operation_id text PRIMARY KEY, company_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
    entry jsonb NOT NULL, UNIQUE (company_id, revision),
    CHECK (entry->>'operationId' = operation_id AND entry->>'companyId' = company_id),
    CHECK ((entry->>'revision')::int = revision AND entry ? 'change' AND entry ? 'effect')
  )
`

export const lockPayables = sql`LOCK TABLE company_payables IN SHARE ROW EXCLUSIVE MODE`

export async function history(tx: Reader, companyId?: string) {
  if (!companyId) return []
  const rows = await tx.select({ entry: events.entry }).from(events)
    .where(eq(events.companyId, companyId)).orderBy(events.revision)
  return rows.map(row => row.entry)
}

export async function replay(tx: Reader, input: PayableInput, actor: string) {
  const [row] = await tx.select({ entry: events.entry }).from(events).where(eq(events.operationId, input.operationId))
  if (!row) return
  const { operationId, companyId, token, revision, change } = row.entry
  const original = { operationId, companyId, token, revision: revision - 1, change }
  if (row.entry.actor !== actor || !isDeepStrictEqual(original, JSON.parse(JSON.stringify(input)))) {
    throw new PayableError('This confirmation belongs to another proposal or operator.', 409)
  }
  return row.entry
}

export async function appendEntry(tx: Writer, entry: PayableEntry) {
  const { operationId, companyId, revision } = entry
  const [saved] = await tx.insert(events).values({ operationId, companyId, revision, entry }).returning({ entry: events.entry })
  return saved.entry
}
