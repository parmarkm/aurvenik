import { and, desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { DemandDraftCommand, DemandDraftEvent, DemandDraftRow } from '../../../shared/demandDrafts'

const events = pgTable('demand_drafts', {
  id: text('operation_id').primaryKey(), company: text('company_id').notNull(), invoice: text('invoice_id').notNull(),
  draft: text('draft_id').notNull(), stage: text().notNull(), instrument: text(),
  command: jsonb().$type<DemandDraftCommand>().notNull(), event: jsonb().$type<DemandDraftEvent>().notNull(),
})

export const createDemandDrafts = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS demand_drafts (
      operation_id text PRIMARY KEY, company_id text NOT NULL, invoice_id text NOT NULL, draft_id text NOT NULL,
      stage text NOT NULL CHECK (stage IN ('receive', 'resolve')), instrument text,
      command jsonb NOT NULL, event jsonb NOT NULL, UNIQUE (draft_id, stage), UNIQUE (company_id, instrument)
    );
    CREATE INDEX IF NOT EXISTS demand_draft_invoice ON demand_drafts (company_id, invoice_id);
  END $$`

export type Reader = Pick<PgliteDatabase, 'select'>
type Writer = Pick<PgliteDatabase, 'insert'>

export async function priorDraftOperation(tx: Reader, id: string) {
  const [row] = await tx.select().from(events).where(eq(events.id, id))
  return row
}

export async function duplicateInstrument(tx: Reader, company: string, instrument: string) {
  const [row] = await tx.select({ id: events.id }).from(events).where(and(eq(events.company, company), eq(events.instrument, instrument)))
  return !!row
}

export async function draftRows(tx: Reader, company: string, invoice?: string) {
  const rows = await tx.select({ event: events.event }).from(events)
    .where(and(eq(events.company, company), invoice ? eq(events.invoice, invoice) : undefined))
    .orderBy(desc(sql`${events.event}->>'at'`), events.id)
  const resolutions = new Map(rows.flatMap(({ event }) => event.action === 'receive' ? [] : [[event.draft, event] as const]))
  return rows.flatMap(({ event }): DemandDraftRow[] => event.action === 'receive'
    ? [{ received: event, resolution: resolutions.get(event.id) }] : [])
}

export async function draftAllocations(tx: Reader, company: string, invoice?: string) {
  return (await draftRows(tx, company, invoice)).reduce((balances, row) => {
    const { invoice, amount } = row.received
    const tally = balances.get(invoice) ?? { held: 0, cleared: 0 }
    if (!row.resolution) tally.held += amount
    if (row.resolution?.action === 'clear') tally.cleared += amount
    balances.set(invoice, tally)
    return balances
  }, new Map<string, { held: number; cleared: number }>())
}

export async function appendDraft(tx: Writer, company: string, command: DemandDraftCommand, event: DemandDraftEvent, instrument?: string) {
  await tx.insert(events).values({
    id: event.id, company, invoice: event.invoice, draft: event.action === 'receive' ? event.id : event.draft,
    stage: event.action === 'receive' ? 'receive' : 'resolve', instrument, command, event,
  })
  return event
}
