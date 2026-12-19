import { desc, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { BatchPlan } from '../../shared/batches'

type Snapshot = Omit<BatchPlan, 'operationId' | 'number'>

export const plans = pgTable('counter_batch_plans', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  snapshot: jsonb('snapshot').$type<Snapshot>().notNull(),
})

export const createBatches = sql`
  CREATE TABLE IF NOT EXISTS counter_batch_plans (
    number serial PRIMARY KEY,
    operation_id text NOT NULL UNIQUE,
    fingerprint text NOT NULL,
    snapshot jsonb NOT NULL
  )
`

// Purchased resale lots also contain output. Only completed production belongs in this history.
export function readCompletedOutputs(db: Pick<PgliteDatabase, 'select'>) {
  return db.select({
    number: plans.number,
    manufactured: sql<string>`${plans.snapshot}#>>'{output,manufactured}'`,
    quantity: sql`${plans.snapshot}#>>'{output,quantity}'`.mapWith(Number),
  }).from(plans).where(sql`${plans.snapshot}->'output' IS NOT NULL AND ${plans.snapshot}->'purchase' IS NULL`)
    .orderBy(desc(plans.number))
}
