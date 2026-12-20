import { asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { BatchPlan } from '../../shared/batches'

type Snapshot = Omit<BatchPlan, 'operationId' | 'number'>

const plans = pgTable('counter_batch_plans', {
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

export type ProductionChange = (
  tx: Pick<PgliteDatabase, 'select' | 'insert'>, batch: BatchPlan,
) => Promise<Pick<BatchPlan, 'production' | 'output' | 'materialUse' | 'labelJob'> | undefined>

type Reader = Pick<PgliteDatabase, 'select'>
type NewBatch = { operationId: string; fingerprint: string; snapshot: Snapshot }
export type BatchRow = NewBatch & { number: number }

export async function insertBatch(tx: Pick<PgliteDatabase, 'insert'>, input: NewBatch): Promise<BatchRow> {
  const [row] = await tx.insert(plans).values(input).returning()
  if (!row) throw new Error('Missing batch after save.')
  return row
}

export async function changeBatch(tx: Pick<PgliteDatabase, 'update'>, number: number, snapshot: Snapshot): Promise<BatchRow> {
  const [row] = await tx.update(plans).set({ snapshot }).where(eq(plans.number, number)).returning()
  if (!row) throw new Error('Missing batch after update.')
  return row
}

export async function batchForCommand(tx: Reader, operationId: string): Promise<BatchRow | undefined> {
  const [row] = await tx.select().from(plans).where(eq(plans.operationId, operationId))
  return row
}

export async function batchByNumber(tx: Reader, number: number): Promise<BatchRow | undefined> {
  const [row] = await tx.select().from(plans).where(eq(plans.number, number))
  return row
}

export async function readBatches(tx: Reader, order: 'newest' | 'oldest' = 'oldest'): Promise<BatchRow[]> {
  return tx.select().from(plans).orderBy(order === 'newest' ? desc(plans.number) : asc(plans.number))
}

export async function batchesByNumber(tx: Reader, numbers: number[]): Promise<BatchRow[]> {
  return tx.select().from(plans).where(inArray(plans.number, numbers))
}

export async function hasBatch(tx: Reader, productId: string) {
  const [plan] = await tx.select({ number: plans.number }).from(plans)
    .where(sql`${plans.snapshot}->>'productId' = ${productId}`).limit(1)
  return !!plan
}

export async function pendingRecipes(tx: Reader, today: string) {
  return tx.select({ recipe: plans.snapshot }).from(plans).where(sql`
    ${plans.snapshot}->'production' IS NULL AND ${plans.snapshot}->'output' IS NULL
    AND ${plans.snapshot}->'purchase' IS NULL AND ${plans.snapshot}->'materialUse' IS NULL
    AND ${plans.snapshot}->>'expiry' >= ${today}
  `)
}

export async function batchesForSupply(tx: Reader, today: string, since: string): Promise<BatchRow[]> {
  // Expired output no longer covers demand but may still have been discarded this week.
  const { snapshot } = plans
  return tx.select().from(plans).where(sql`
    ${snapshot}->'purchase' IS NULL AND (
      coalesce(${snapshot}#>>'{output,expiry}', ${snapshot}->>'expiry') >= ${today}
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(${snapshot}->'waste') w WHERE w->>'reportedAt' >= ${since}
      )
    )
  `).orderBy(asc(plans.number))
}

// These projections contain no command IDs, fingerprints or mutable table handles.
export const batchSnapshots = sql`(SELECT snapshot FROM ${plans})`
export const manufacturedBatches = sql`(
  SELECT number, (snapshot#>>'{output,quantity}')::int AS quantity FROM ${plans}
  WHERE snapshot->'purchase' IS NULL
)`

export const historicalTransfers = sql`(
  SELECT item->>'operationId' AS operation_id, p.number AS batch FROM ${plans} p
  CROSS JOIN LATERAL jsonb_array_elements(
    COALESCE(p.snapshot->'dispatches','[]'::jsonb) || COALESCE(p.snapshot->'receipts','[]'::jsonb)
  ) AS item WHERE item->>'operationId' IS NOT NULL
)`
