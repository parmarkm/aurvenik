import { and, asc, eq, gte, lt, notExists, sql } from 'drizzle-orm'
import { alias, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ReturnConfirmation, ReturnRequest, ReturnView } from '../../../shared/returns'

const events = pgTable('counter_sale_returns', {
  id: text('operation_id').primaryKey(),
  company: text('company_id').notNull(),
  outlet: text('outlet_id').notNull(),
  receipt: integer().notNull(),
  order: text('order_id').notNull(),
  issue: text('issue_id').notNull(),
  approval: text('approval_id'),
  action: text().$type<ReturnRequest['action']>().notNull(),
  actor: text().notNull(),
  at: text('recorded_at').notNull(),
  command: jsonb().$type<ReturnConfirmation>().notNull(),
  view: jsonb().$type<ReturnView>().notNull(),
  creditIds: jsonb('credit_ids').$type<string[]>().notNull(),
})

export const createSaleReturns = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS counter_sale_returns (
      operation_id text PRIMARY KEY, company_id text NOT NULL, outlet_id text NOT NULL,
      receipt integer NOT NULL, order_id text NOT NULL, issue_id text NOT NULL,
      approval_id text REFERENCES counter_sale_returns(operation_id),
      action text NOT NULL CHECK (action IN ('approve', 'record')),
      actor text NOT NULL, recorded_at text NOT NULL,
      command jsonb NOT NULL, view jsonb NOT NULL, credit_ids jsonb NOT NULL,
      UNIQUE (company_id, receipt, action), UNIQUE (issue_id, action),
      CHECK ((action = 'record') = (approval_id IS NOT NULL)),
      CHECK (command->>'id' = operation_id AND command#>>'{request,action}' = action
        AND (view->>'receipt')::integer = receipt AND jsonb_array_length(credit_ids) > 0)
    );
    CREATE INDEX IF NOT EXISTS sale_refund_date ON counter_sale_returns (recorded_at) WHERE action = 'record';
  END $$`

type Reader = Pick<PgliteDatabase, 'select'>
type Writer = Pick<PgliteDatabase, 'insert' | 'execute'>
type Site = { company: string; outlet: string }

export async function savedReturn(tx: Reader, id: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, id))
  return row
}

export async function returnSteps(tx: Reader, company: string, receipt: number) {
  const rows = await tx.select().from(events).where(and(eq(events.company, company), eq(events.receipt, receipt)))
  return { approval: rows.find(row => row.action === 'approve'), payout: rows.find(row => row.action === 'record') }
}

export function pendingReturns(tx: Reader, site: Site) {
  const paid = alias(events, 'paid')
  const recorded = tx.select({ id: paid.id }).from(paid).where(eq(paid.approval, events.id))
  return tx.select({
    receipt: events.receipt, approvedAt: events.at,
    invoice: sql<string>`${events.view}->>'invoice'`,
    total: sql<number>`${events.view}->>'total'`.mapWith(Number),
  }).from(events).where(and(eq(events.company, site.company), eq(events.outlet, site.outlet),
    eq(events.action, 'approve'), notExists(recorded))).orderBy(asc(events.at), asc(events.receipt))
}

export async function clearedCredits(tx: Reader, company: string) {
  const rows = await tx.select({ ids: events.creditIds }).from(events)
    .where(and(eq(events.company, company), eq(events.action, 'record')))
  return rows.flatMap(row => row.ids)
}

export async function returnCollections(tx: Reader, { start, end }: { start: string; end: string }) {
  const rows = await tx.select({ view: events.view }).from(events)
    .where(and(eq(events.action, 'record'), gte(events.at, start), lt(events.at, end)))
  return rows.map(({ view }) => ({ total: view.total, tender: view.tender }))
}

export async function addReturn(tx: Writer, row: typeof events.$inferInsert, code: string) {
  await tx.insert(events).values(row)
  const title = row.action === 'approve' ? 'Sale return approved' : 'Sale refund recorded'
  const detail = 'Receipt ' + row.receipt + ' · ' + code
  await tx.execute(sql`SELECT record_site_activity(${title}::text, ${detail}::text,
    ARRAY[${row.id}, ${row.order}, ${row.issue}, ${row.outlet}]::text[], ${row.actor}::text, ${code}::text)`)
  return row.view
}
