import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { CompanyError } from '../../../shared/company'
import type { PosEntry, PosApproval } from '../../../shared/posBilling'
import type { Reader, Writer } from './rows'

// One counter and legal entity per installation. A pause is a new revision,
// never deletion of authority that has already been used on a receipt.
const policies = pgTable('company_pos_approvals', {
  id: text('operation_id').primaryKey(),
  revision: integer().notNull().unique(),
  entry: jsonb().$type<PosEntry>().notNull(),
  request: jsonb().$type<PosApproval>().notNull(),
})

export const createPosBilling = sql`
  CREATE TABLE IF NOT EXISTS company_pos_approvals (
    operation_id text PRIMARY KEY, revision integer NOT NULL UNIQUE CHECK (revision > 0),
    entry jsonb NOT NULL, request jsonb NOT NULL,
    CHECK (entry->>'id' = operation_id AND (entry->>'revision')::int = revision),
    CHECK (request->>'id' = operation_id AND (request->>'revision')::int = revision - 1)
  )
`

export async function currentPos(tx: Reader) {
  const [last] = await tx.select({ entry: policies.entry }).from(policies).orderBy(desc(policies.revision)).limit(1)
  return last?.entry as PosEntry | undefined
}

export async function activePolicy(tx: Reader) {
  return (await currentPos(tx))?.policy ?? undefined
}

export async function repeatedApproval(tx: Reader, request: PosApproval, actor: string) {
  const [row] = await tx.select().from(policies).where(eq(policies.id, request.id))
  if (!row) return
  if (row.entry.actor !== actor || !isDeepStrictEqual(row.request, request)) {
    throw new CompanyError('This operation belongs to a different POS approval.', 409)
  }
  return row.entry
}

export async function appendApproval(tx: Writer, request: PosApproval, entry: PosEntry) {
  await tx.insert(policies).values({ id: entry.id, revision: entry.revision, entry, request })
  return entry
}
