import { isDeepStrictEqual } from 'node:util'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { BillApproval, BillEntry } from '../../../shared/billing'
import { fiscalPrefix } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import { createHandovers } from './handoverRows'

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
    CREATE INDEX IF NOT EXISTS billing_setup ON company_billing (company_id, revision)
      WHERE entry#>>'{change,kind}' = 'setup';
    CREATE INDEX IF NOT EXISTS billing_credit_source ON company_billing ((entry#>>'{change,original}'))
      WHERE entry#>>'{change,kind}' = 'credit';
    CREATE UNIQUE INDEX IF NOT EXISTS billing_series ON company_billing
      ((entry#>>'{document,result,registration,gstin}'), (entry#>>'{document,number}'))
      WHERE entry ? 'document';
    ${createHandovers};
  END $$
`

export const lockBilling = sql`LOCK TABLE company_billing IN SHARE ROW EXCLUSIVE MODE`

export async function history(tx: Pick<Reader, 'select'>, companyId: string) {
  const rows = await tx.select({ entry: events.entry }).from(events)
    .where(eq(events.companyId, companyId)).orderBy(events.revision)
  return rows.map(row => row.entry)
}

// Even one line credited in Books invalidates the original kitchen instructions.
export async function creditedReceipts(tx: Pick<Reader, 'select'>, numbers: number[]) {
  if (!numbers.length) return new Set<number>()
  const originals = tx.select({ id: sql<string>`${events.entry}#>>'{change,original}'` }).from(events)
    .where(sql`${events.entry}#>>'{change,kind}' = 'credit'`)
  const rows = await tx.select({ receipt: events.receipt }).from(events)
    .where(and(inArray(events.receipt, numbers), inArray(events.id, originals)))
  return new Set(rows.flatMap(({ receipt }) => receipt === null ? [] : [receipt]))
}

// Read only the two serials and the policy required to validate and post
// a new walk-in. Existing documents, including buyer details, stay in Books.
async function latestSerial(tx: Reader, gstin: string, prefix: string) {
  const number = sql<string>`${events.entry}#>>'{document,number}'`
  const [last] = await tx.select({ number, date: sql<string>`${events.entry}#>>'{document,date}'` }).from(events)
    .where(sql`${events.entry} ? 'document' AND ${events.entry}#>>'{document,result,registration,gstin}' = ${gstin}
      AND ${number} BETWEEN ${prefix + '000001'} AND ${prefix + '999999'}`)
    .orderBy(desc(number)).limit(1)
  return last
}

export async function counterState(tx: Reader, companyId: string, gstin: string, date: string) {
  const company = eq(events.companyId, companyId)
  const [last] = await tx.select({ revision: events.revision }).from(events)
    .where(company).orderBy(desc(events.revision)).limit(1)
  const [setup] = await tx.select({ entry: events.entry }).from(events)
    .where(and(company, sql`${events.entry}#>>'{change,kind}' = 'setup'`)).orderBy(desc(events.revision)).limit(1)
  const invoice = await latestSerial(tx, gstin, fiscalPrefix('invoice', date))
  const supply = await latestSerial(tx, gstin, fiscalPrefix('supply', date))
  return { entries: setup ? [setup.entry] : [], counterSeries: { revision: last?.revision ?? 0, gstin, invoice, supply } }
}

export async function replay(tx: Reader, input: BillApproval, actor: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, input.id))
  if (!row) return
  const { entry, proof } = row
  const { id, companyId, revision, change } = entry
  const original = { id, companyId, revision: revision - 1, change, proof }
  if (entry.pickup || entry.actor !== actor || !isDeepStrictEqual(original, JSON.parse(JSON.stringify(input)))) {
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

export async function priorPickup(tx: Reader, id: string) {
  const [row] = await tx.select({ entry: events.entry, proof: events.proof }).from(events).where(eq(events.id, id))
  return row
}
