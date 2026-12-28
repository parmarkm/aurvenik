import { and, eq, gte, lt, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { RefundCommand, RefundEvent } from '../../../shared/advanceRefunds'

const events = pgTable('preorder_refunds', {
  id: text('operation_id').primaryKey(),
  company: text('company_id').notNull(),
  receipt: text('receipt_id').notNull(),
  action: text().notNull().$type<RefundCommand['action']>(),
  at: text('recorded_at').notNull(),
  command: jsonb().$type<RefundCommand>().notNull(),
  event: jsonb().$type<RefundEvent>().notNull(),
})

export const createRefunds = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS preorder_refunds (
      operation_id text PRIMARY KEY, company_id text NOT NULL, receipt_id text NOT NULL,
      action text NOT NULL CHECK (action IN ('approve', 'record')), recorded_at text NOT NULL,
      command jsonb NOT NULL, event jsonb NOT NULL,
      UNIQUE (receipt_id, action),
      CHECK (event->>'id' = operation_id AND event->>'action' = action
        AND event->>'receipt' = receipt_id AND event->>'at' = recorded_at)
    );
    CREATE INDEX IF NOT EXISTS preorder_refund_company ON preorder_refunds (company_id);
    CREATE INDEX IF NOT EXISTS preorder_refund_date ON preorder_refunds (recorded_at) WHERE action = 'record';
  END $$`

export type Reader = Pick<PgliteDatabase, 'select'>
type Writer = Pick<PgliteDatabase, 'insert'>

export async function findOperation(tx: Reader, id: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, id))
  return row
}

export async function refundHistory(tx: Reader, company: string, receipt?: string) {
  const rows = await tx.select({ event: events.event }).from(events)
    .where(and(eq(events.company, company), receipt ? eq(events.receipt, receipt) : undefined))
  return rows.map(row => row.event)
}

export async function addEvent(tx: Writer, company: string, command: RefundCommand, event: RefundEvent) {
  await tx.insert(events).values({ id: event.id, company, receipt: event.receipt, action: event.action, at: event.at, command, event })
  return event
}

export async function refundCollections(tx: Reader, { start, end }: { start: string; end: string }) {
  const rows = await tx.select({ event: events.event }).from(events)
    .where(and(eq(events.action, 'record'), gte(events.at, start), lt(events.at, end)))
  return rows.flatMap(({ event }) => event.action === 'record'
    ? [{ total: event.amount, tender: { [event.method]: event.amount } }] : [])
}

export async function refundedReceipts(tx: Reader, company: string) {
  const rows = await tx.select({ receipt: events.receipt }).from(events)
    .where(and(eq(events.company, company), eq(events.action, 'record')))
  return rows.map(row => row.receipt)
}
