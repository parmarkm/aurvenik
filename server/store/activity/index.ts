import { and, desc, eq, lt, sql } from 'drizzle-orm'
import { pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ActivityPage, ActivityQuery } from '../../../shared/activity'
import { bindActivityClock } from './context'
import { projections, install } from './schema'

const events = pgTable('operator_activity', {
  number: serial().primaryKey(),
  at: text().notNull(),
  actor: text().notNull(),
  outlet: text().notNull(),
  action: text().notNull(),
  details: text().notNull(),
  links: text().array().notNull(),
  transactionId: text('transaction_id').notNull(),
})

export async function installActivity(db: PgliteDatabase, clock: () => Date) {
  await db.transaction(async tx => {
    for (const statement of install) await tx.execute(sql.raw(statement))
    // All identifiers and projections are static application DDL.
    for (const [table, body] of Object.entries(projections)) {
      if (['counter_cart_actions', 'preorder_advances', 'preorder_refunds', 'payment_settings', 'demand_drafts', 'sandbox_upi_attempts', 'sandbox_upi_outcomes'].includes(table)) {
        const existing = await tx.execute(sql`SELECT to_regclass(${table}) AS present`)
        if (!existing.rows[0]?.present) continue
      }
      await tx.execute(sql.raw(`CREATE OR REPLACE FUNCTION trace_${table}() RETURNS TRIGGER AS $$
        BEGIN
          IF nullif(current_setting('aurvenik.activity', true), '') IS NULL THEN RETURN NULL; END IF;
          IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN RETURN NULL; END IF;
          ${body}
          RETURN NULL;
        END;
        $$ LANGUAGE plpgsql`))
      await tx.execute(sql.raw(`CREATE OR REPLACE TRIGGER operator_change AFTER INSERT OR UPDATE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION trace_${table}()`))
    }
  })
  bindActivityClock(db, clock)
}

function matching(search: string) {
  const term = search.toLowerCase().replace(/^(batch|receipt) #?0*([1-9]\d*)$/, '$1 #$2')
  if (!term) return
  if (/^by [a-z0-9_.-]+$/.test(term)) return eq(events.actor, term.slice(3))
  if (/^(batch|receipt) #\d+$/.test(term)) {
    const link = term[0].toUpperCase() + term.slice(1)
    return sql`${events.links} @> ARRAY[${link}]::text[]`
  }
  return sql`strpos(lower(concat_ws(' ', ${events.actor}, ${events.details}, ${events.action},
    array_to_string(${events.links}, ' '), ${events.transactionId})), ${term}) > 0`
}

const size = 25
export function activityStore(db: PgliteDatabase) {
  return {
    async read({ search, before }: ActivityQuery): Promise<ActivityPage> {
      const rows = await db.select().from(events)
        .where(and(matching(search), before ? lt(events.number, before) : undefined))
        .orderBy(desc(events.number)).limit(size + 1)
      return { events: rows.slice(0, size), more: rows.length > size }
    },
  }
}
