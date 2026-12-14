import { desc, eq, sql } from 'drizzle-orm'
import { boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Directory } from '../../shared/directory'
import type { StaffRole } from '../../shared/staff'
import type { StaffAccount } from '../staff-config'

export const credentials = pgTable('staff_directory_credentials', {
  username: text().primaryKey(),
  role: text().$type<StaffRole>().notNull(),
  active: boolean().notNull(),
  verifier: text().notNull(),
})
export const events = pgTable('staff_directory_events', {
  operationId: text('operation_id').primaryKey(),
  revision: integer().notNull().unique(),
  actor: text().notNull(),
  changedAt: text('changed_at').notNull(),
  outlet: text().notNull(),
  action: text().notNull(),
  subject: text().notNull(),
  fingerprint: text().notNull(),
  salt: text(),
  result: jsonb().$type<Directory>().notNull(),
})

// The audit stores the public result. Only the credential table holds current verifiers.
export const createDirectory = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS staff_directory_credentials (
      username text PRIMARY KEY, role text NOT NULL, active boolean NOT NULL, verifier text NOT NULL
    );
    CREATE TABLE IF NOT EXISTS staff_directory_events (
      operation_id text PRIMARY KEY, revision integer UNIQUE NOT NULL,
      actor text NOT NULL, changed_at text NOT NULL, outlet text NOT NULL,
      action text NOT NULL, subject text NOT NULL, fingerprint text NOT NULL, salt text,
      result jsonb NOT NULL
    );
  END $$
`

type Reader = Pick<PgliteDatabase, 'select'>

export async function readDirectory(db: Reader): Promise<Directory> {
  const [latest] = await db.select({ result: events.result }).from(events).orderBy(desc(events.revision)).limit(1)
  return latest?.result ?? { revision: 0, accounts: [] }
}

export async function readAccount(db: Reader, username: string): Promise<StaffAccount | undefined> {
  const [row] = await db.select().from(credentials).where(eq(credentials.username, username))
  if (row?.active) return { username, role: row.role, verifier: row.verifier }
}
