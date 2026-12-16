import { sql } from 'drizzle-orm'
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
