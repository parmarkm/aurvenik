import { and, eq, inArray, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { StudioError, type Draft, type Evidence, type IssueLink, type ReferenceCard, type StudioReceipt } from '../../../shared/studio'
import type { TrialBook } from '../../../shared/trials'
import type { Reader, Writer } from './scope'

export type Effect = {
  id: string
  draft?: Draft
  reference?: ReferenceCard
  evidence?: Evidence
  displayId?: string
  link?: IssueLink
  trials?: TrialBook
}

const entries = pgTable('studio_events', {
  operationId: text('operation_id').primaryKey(),
  siteId: text('site_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  fingerprint: text().notNull(),
  receipt: jsonb().$type<StudioReceipt>().notNull(),
  effect: text().notNull(),
})

export const createEvents = sql`
  CREATE TABLE IF NOT EXISTS studio_events (
    operation_id text PRIMARY KEY, site_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
    actor text NOT NULL, fingerprint text NOT NULL, receipt jsonb NOT NULL, effect text NOT NULL,
    UNIQUE (site_id, revision),
    CHECK (receipt->>'operationId' = operation_id AND (receipt->>'revision')::int = revision)
  )
`

export async function lock(tx: Writer) {
  await tx.execute(sql`LOCK TABLE studio_events IN SHARE ROW EXCLUSIVE MODE`)
}

export async function replay(tx: Reader, operationId: string, actor: string, fingerprint: string) {
  const [prior] = await tx.select().from(entries).where(eq(entries.operationId, operationId))
  if (!prior) return
  if (prior.actor !== actor || prior.fingerprint !== fingerprint) {
    throw new StudioError('This request belongs to another change or operator.', 409)
  }
  return prior.receipt
}

// Preserve object order in the immutable snapshots used to compute specification hashes.
export async function append(tx: Writer, siteId: string, actor: string, fingerprint: string, receipt: StudioReceipt, result: Effect) {
  const { operationId, revision } = receipt
  await tx.insert(entries).values({ siteId, operationId, revision, actor, fingerprint, receipt, effect: JSON.stringify(result) })
}

export async function history(tx: Reader, siteId: string) {
  const rows = await tx.select({ effect: entries.effect, receipt: entries.receipt })
    .from(entries).where(eq(entries.siteId, siteId)).orderBy(entries.revision)
  return rows.map(row => ({ effect: JSON.parse(row.effect) as Effect, receipt: row.receipt }))
}

export async function effectAt(tx: Reader, siteId: string, id: string) {
  const [row] = await tx.select({ effect: entries.effect }).from(entries)
    .where(and(eq(entries.siteId, siteId), eq(entries.operationId, id)))
  return row && (JSON.parse(row.effect) as Effect)
}

export async function hasTrial(tx: Reader, siteId: string) {
  const action = sql<string>`${entries.receipt}->>'action'`
  const [start] = await tx.select({ id: entries.operationId }).from(entries)
    .where(and(eq(entries.siteId, siteId), inArray(action, ['startTrial', 'forkTrial']))).limit(1)
  return !!start
}
