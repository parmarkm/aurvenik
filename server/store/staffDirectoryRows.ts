import { desc, eq, sql } from 'drizzle-orm'
import { boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Directory } from '../../shared/directory'
import type { StaffRole } from '../../shared/staff'
import type { StaffAccount } from '../staff-config'

const credentials = pgTable('staff_directory_credentials', {
  username: text().primaryKey(),
  role: text().$type<StaffRole>().notNull(),
  active: boolean().notNull(),
  verifier: text().notNull(),
})
const events = pgTable('staff_directory_events', {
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

export async function insertAccounts(tx: Pick<PgliteDatabase, 'insert'>, values: (typeof credentials.$inferInsert)[]) {
  await tx.insert(credentials).values(values)
}

export async function editAccess(
  tx: Pick<PgliteDatabase, 'update'>, username: string, values: { role: StaffRole; active: boolean; verifier?: string },
) {
  await tx.update(credentials).set(values).where(eq(credentials.username, username))
}

export async function recordDirectoryChange(tx: Pick<PgliteDatabase, 'insert'>, entry: typeof events.$inferInsert) {
  await tx.insert(events).values(entry)
}

export async function readDirectoryChange(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [prior] = await tx.select().from(events).where(eq(events.operationId, operationId))
  return prior
}

// Only the public account snapshots participate. Verifiers, salts and fingerprints stay in the directory.
export const staffActivity = `
  DECLARE
    before_access text;
    after_access text;
    action_label text;
  BEGIN
    IF NEW.action = 'import-staff-file' THEN
      SELECT string_agg(format('%s (%s)', item->>'username', item->>'role'), ', ')
        INTO after_access FROM jsonb_array_elements(NEW.result->'accounts') item;
      action_label := 'Accounts imported';
    ELSE
      SELECT (item->>'role') || CASE WHEN (item->>'active')::boolean THEN ' active' ELSE ' disabled' END
        INTO before_access FROM staff_directory_events prior, jsonb_array_elements(prior.result->'accounts') item
        WHERE prior.revision = NEW.revision - 1 AND item->>'username' = NEW.subject;
      SELECT (item->>'role') || CASE WHEN (item->>'active')::boolean THEN ' active' ELSE ' disabled' END
        INTO after_access FROM jsonb_array_elements(NEW.result->'accounts') item WHERE item->>'username' = NEW.subject;
      action_label := CASE NEW.action WHEN 'create' THEN 'Account created'
        WHEN 'update-with-password' THEN 'Password reset' ELSE 'Access updated' END;
    END IF;
    PERFORM record_activity('Staff access changed',
      concat_ws(' · ', NEW.subject, action_label, concat_ws(' → ', before_access, after_access)),
      ARRAY[NEW.operation_id, NEW.subject], NEW.actor);
  END;`
