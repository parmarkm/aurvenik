import { desc, eq, sql } from 'drizzle-orm'
import { integer, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { KitchenAction, KitchenResult } from '../../../shared/kitchen/progress'

const operations = pgTable('counter_kitchen_steps', {
  operationId: text('operation_id').primaryKey(),
  position: serial('position').notNull(),
  orderId: text('order_id').notNull(),
  number: integer().notNull(),
  outlet: text().notNull(),
  revision: integer().notNull(),
  action: text().$type<KitchenAction>().notNull(),
  proof: text().notNull(),
  actor: text().notNull(),
  at: text().notNull(),
})

export const createKitchenSteps = sql`
  CREATE TABLE IF NOT EXISTS counter_kitchen_steps (
    operation_id text PRIMARY KEY,
    position serial NOT NULL,
    order_id text NOT NULL REFERENCES counter_holds(operation_id),
    number integer NOT NULL, outlet text NOT NULL, revision integer NOT NULL,
    action text NOT NULL CHECK (action IN ('start', 'ready', 'handoff')),
    proof text NOT NULL, actor text NOT NULL, at text NOT NULL,
    UNIQUE (order_id, revision, action)
  )
`

// The sequence orders confirmations even if the shop clock is adjusted.
export function latestSteps(tx: Pick<PgliteDatabase, 'selectDistinctOn'>, outlet: string) {
  const { orderId, revision, action, at, position } = operations
  return tx.selectDistinctOn([orderId], { orderId, revision, action, at }).from(operations)
    .where(eq(operations.outlet, outlet)).orderBy(orderId, desc(position)).as('last_step')
}

export async function savedStep(tx: Pick<PgliteDatabase, 'select'>, id: string) {
  const [row] = await tx.select().from(operations).where(eq(operations.operationId, id))
  return row
}

export async function kitchenState(tx: Pick<PgliteDatabase, 'select'>, orderId: string) {
  const { action, at, revision, number } = operations
  const rows = await tx.select({ action, at, revision, number }).from(operations)
    .where(eq(operations.orderId, orderId)).orderBy(desc(operations.position)).limit(1)
  return rows.at(0)
}

const titles = { start: 'Kitchen preparation', ready: 'Kitchen ready', handoff: 'Kitchen handoff' }

export async function saveStep(
  tx: Pick<PgliteDatabase, 'insert' | 'execute'>, row: typeof operations.$inferInsert, code: string,
): Promise<KitchenResult> {
  await tx.insert(operations).values(row)
  const { action, number, revision, at } = row
  const details = 'KOT ' + number + ' · Revision ' + revision + ' · ' + code
  await tx.execute(sql`SELECT record_site_activity(${titles[action]}::text, ${details}::text,
    ARRAY[${row.orderId}, ${row.operationId}, ${row.outlet}]::text[], ${row.actor}::text, ${code}::text)`)
  return { number, revision, action, at }
}
