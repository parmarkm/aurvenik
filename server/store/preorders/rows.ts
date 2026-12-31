import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { DirectoryError } from '../../../shared/directory'
import { policyApproval, type PolicyEvent } from '../../../shared/preorders'
import { isDeepStrictEqual } from 'node:util'

const published = pgTable('staff_preorder_published', {
  revision: integer().primaryKey(), id: text('operation_id').notNull().unique(),
})
const log = pgTable('staff_preorder_policy', {
  id: text('operation_id').primaryKey(), revision: integer().notNull().unique(),
  entry: jsonb().$type<PolicyEvent>().notNull(),
})
export const createPublicationLog = sql`
  CREATE TABLE IF NOT EXISTS staff_preorder_published (
    revision integer PRIMARY KEY, operation_id text UNIQUE NOT NULL
  )
`
// One mapped outlet per installation. Refuse a remap rather than loading an unrelated policy.
export const createPolicyHistory = sql`
  CREATE TABLE IF NOT EXISTS staff_preorder_policy (
    operation_id text PRIMARY KEY, revision integer NOT NULL UNIQUE CHECK (revision > 0),
    entry jsonb NOT NULL, CHECK (entry->>'id' = operation_id AND (entry->>'revision')::int = revision - 1)
  )
`
type Reader = Pick<PgliteDatabase, 'select'>
const stored = policyApproval.extend({ actor: z.string().min(1), at: z.iso.datetime(), before: policyApproval.shape.policy })

export async function history(tx: Reader) {
  const rows = await tx.select().from(log).orderBy(log.revision)
  const markers = await tx.select().from(published).orderBy(published.revision)
  if (markers.length !== rows.length || markers.some((m, i) => m.id !== rows[i].id || m.revision !== rows[i].revision)) {
    throw new DirectoryError('Pre-order settings need recovery. Contact the Owner.', 409)
  }
  return rows.map(({ entry, revision, id }, index) => {
    if (!stored.safeParse(entry).success || revision !== index + 1 || entry.id !== id || entry.revision !== index ||
        (index && (!isDeepStrictEqual(rows[index - 1].entry.policy, entry.before) ||
        rows[index - 1].entry.companyId !== entry.companyId || rows[index - 1].entry.outletId !== entry.outletId))) {
      throw new DirectoryError('Pre-order settings need recovery. Contact the Owner.', 409)
    }
    return entry
  })
}

export async function append(tx: Pick<PgliteDatabase, 'insert'>, entry: PolicyEvent) {
  await tx.insert(published).values({ id: entry.id, revision: entry.revision + 1 })
  await tx.insert(log).values({ id: entry.id, revision: entry.revision + 1, entry })
}
