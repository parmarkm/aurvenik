import { and, desc, eq, ne, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { BatchPlan } from '../../shared/batches'
import type { ShortageEvidence, ShortageLocation, ShortageReport, ShortageTotals } from '../../shared/shortages'

type Resolution = { foundQuantity?: number; reason: string; decidedAt: string; decidedBy: string }

const shortages = pgTable('finished_shortages', {
  number: serial('number').primaryKey(),
  batch: integer('batch').notNull(),
  location: text('location').$type<ShortageLocation>().notNull(),
  quantity: integer('quantity').notNull(),
  evidence: jsonb('evidence').$type<ShortageEvidence>().notNull(),
  status: text('status').$type<ShortageReport['status']>().notNull().default('pending'),
  decisionId: text('decision_id').unique(),
  resolution: jsonb('resolution').$type<Resolution>(),
})

export const createShortages = sql`
  CREATE TABLE finished_shortages (
    number serial PRIMARY KEY,
    batch integer NOT NULL REFERENCES counter_batch_plans(number),
    location text NOT NULL CHECK (location IN ('bakery', 'outlet')),
    quantity integer NOT NULL CHECK (quantity > 0),
    evidence jsonb NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'found', 'missing')),
    decision_id text UNIQUE,
    resolution jsonb
  )
`

export function report(row: typeof shortages.$inferSelect): ShortageReport {
  const { number, batch, location, quantity, status, evidence, resolution } = row
  return { number, batch, location, quantity, status, ...evidence, ...resolution }
}

type Read = Pick<PgliteDatabase, 'select'>

// The immutable count explains each hold. Balances are projections, never written back into production.
export async function shortageTotals(tx: Read, number?: number) {
  const { batch, location, status, quantity } = shortages
  const rows = await tx.select({ batch, location, status, quantity }).from(shortages)
    .where(and(ne(status, 'found'), number === undefined ? undefined : eq(batch, number)))
  const totals = new Map<number, ShortageTotals>()
  for (const row of rows) {
    if (row.status === 'found') continue
    const balance = totals.get(row.batch) ?? { bakery: { pending: 0, missing: 0 }, outlet: { pending: 0, missing: 0 } }
    balance[row.location][row.status] += row.quantity
    totals.set(row.batch, balance)
  }
  return totals
}

export function includeShortages<T>(snapshot: T, totals?: ShortageTotals) {
  return totals ? { ...snapshot, shortages: totals } : snapshot
}

export async function batchBalances<T extends { number: number; snapshot: Omit<BatchPlan, 'number' | 'operationId'> }>(tx: Read, rows: T[]) {
  const totals = await shortageTotals(tx)
  return rows.map(row => ({ ...row, snapshot: includeShortages(row.snapshot, totals.get(row.number)) }))
}

export type ShortageRow = typeof shortages.$inferSelect

export async function shortageList(tx: Read): Promise<ShortageRow[]> {
  return tx.select().from(shortages).orderBy(desc(shortages.number))
}

export async function findShortage(tx: Read, number: number) {
  const [row] = await tx.select().from(shortages).where(eq(shortages.number, number))
  return row
}

export async function findDecision(tx: Read, operationId: string) {
  const [prior] = await tx.select().from(shortages).where(eq(shortages.decisionId, operationId))
  return prior
}

export async function recordShortages(tx: Pick<PgliteDatabase, 'insert'>, entries: (typeof shortages.$inferInsert)[]) {
  if (entries.length) await tx.insert(shortages).values(entries)
}

export async function resolveShortage(
  tx: Pick<PgliteDatabase, 'update'>, number: number, status: 'found' | 'missing', decisionId: string, resolution: Resolution,
) {
  const [saved] = await tx.update(shortages).set({ status, decisionId, resolution })
    .where(eq(shortages.number, number)).returning()
  return report(saved)
}

export const shortageTableExists = sql`SELECT to_regclass('finished_shortages') AS existing`
