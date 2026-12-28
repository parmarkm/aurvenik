import { desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { SandboxUpiStart } from '../../../shared/upiSandbox'

export type Attempt = SandboxUpiStart & {
  owner: string; scope: string; amount: number; currency: 'INR'; createdAt: string; expiresAt: string
}

const attempts = pgTable('sandbox_upi_attempts', {
  id: text().primaryKey(), bill: text().notNull(), scope: text().notNull(), at: text().notNull(),
  attempt: jsonb().$type<Attempt>().notNull(),
})
export const createSandboxAttempts = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS sandbox_upi_attempts (
      id text PRIMARY KEY, bill text NOT NULL, scope text NOT NULL, at text NOT NULL, attempt jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sandbox_upi_bill ON sandbox_upi_attempts (bill, at);
    CREATE INDEX IF NOT EXISTS sandbox_upi_scope ON sandbox_upi_attempts (scope, at);
  END $$`
export type Reader = Pick<PgliteDatabase, 'select'>
export type Writer = Reader & Pick<PgliteDatabase, 'insert' | 'update' | 'execute' | 'selectDistinctOn'>

export async function attemptById(tx: Reader, id: string) {
  const [row] = await tx.select({ attempt: attempts.attempt }).from(attempts).where(eq(attempts.id, id))
  return row?.attempt
}

export async function billAttempts(tx: Reader, id: string) {
  const rows = await tx.select({ attempt: attempts.attempt }).from(attempts)
    .where(eq(attempts.bill, id)).orderBy(desc(attempts.at), desc(attempts.id))
  return rows.map(row => row.attempt)
}

export async function outletAttempts(tx: Reader, scope: string) {
  const rows = await tx.select({ attempt: attempts.attempt }).from(attempts)
    .where(eq(attempts.scope, scope)).orderBy(desc(attempts.at), desc(attempts.id)).limit(24)
  return rows.map(row => row.attempt)
}

export async function storeAttempt(tx: Writer, attempt: Attempt) {
  await tx.insert(attempts).values({ id: attempt.id, bill: attempt.order.operationId, scope: attempt.scope, at: attempt.createdAt, attempt })
}
