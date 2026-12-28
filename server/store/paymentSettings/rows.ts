import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { PaymentSettingsView } from '../../../shared/paymentSettings'

const revisions = pgTable('payment_settings', {
  id: text('operation_id').primaryKey(), scope: text().notNull(), revision: integer().notNull(),
  actor: text().notNull(), at: text().notNull(), result: jsonb().$type<PaymentSettingsView>().notNull(),
})

export const createPaymentSettings = sql`
  CREATE TABLE IF NOT EXISTS payment_settings (
    operation_id text PRIMARY KEY, scope text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
    actor text NOT NULL, at text NOT NULL, result jsonb NOT NULL, UNIQUE (scope, revision)
  )
`
export async function lockPaymentSettings(tx: Pick<PgliteDatabase, 'execute'>) {
  await tx.execute(sql`LOCK TABLE payment_settings IN SHARE ROW EXCLUSIVE MODE`)
}

export type Reader = Pick<PgliteDatabase, 'select'>

export async function currentPaymentPolicy(tx: Reader, scope: string) {
  const [row] = await tx.select({ result: revisions.result }).from(revisions).where(eq(revisions.scope, scope))
    .orderBy(desc(revisions.revision)).limit(1)
  return row?.result
}

export async function previousPaymentPolicy(tx: Reader, id: string) {
  const [row] = await tx.select().from(revisions).where(eq(revisions.id, id))
  return row
}

export async function savePaymentPolicy(tx: Pick<PgliteDatabase, 'insert'>, id: string, actor: string, at: string, result: PaymentSettingsView) {
  await tx.insert(revisions).values({ id, actor, at, scope: result.scope, revision: result.revision, result })
  return result
}
