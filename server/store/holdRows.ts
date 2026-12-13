import { eq, sql } from 'drizzle-orm'
import { bigint, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Held } from '../../shared/holds'

export type Terminal = 'discarded' | 'completed'

export const holds = pgTable('counter_holds', {
  operationId: text('operation_id').primaryKey(),
  sequence: serial('sequence').notNull(),
  fingerprint: text('fingerprint').notNull(),
  state: text('state').$type<'active' | Terminal>().notNull(),
  activeLabel: text('active_label').unique(),
  held: jsonb('held').$type<Held>(),
  claimId: text('claim_id'),
  claimUntil: bigint('claim_until', { mode: 'number' }),
})

const create = sql`
  CREATE TABLE IF NOT EXISTS counter_holds (
    operation_id text PRIMARY KEY,
    sequence serial NOT NULL,
    fingerprint text NOT NULL,
    state text NOT NULL CHECK (state IN ('active', 'discarded', 'completed')),
    active_label text UNIQUE,
    held jsonb,
    CHECK ((state = 'active') = (held IS NOT NULL)),
    CHECK ((state = 'active') = (active_label IS NOT NULL))
  )
`

export async function createHolds(db: PgliteDatabase) {
  await db.execute(create)
  // Existing unpaid orders start without a reservation.
  await db.execute(sql`
    ALTER TABLE counter_holds
      ADD COLUMN IF NOT EXISTS claim_id text,
      ADD COLUMN IF NOT EXISTS claim_until bigint
  `)
}

export async function find(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select().from(holds).where(eq(holds.operationId, operationId))
  return row
}
