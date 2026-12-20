import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ClosingRecord } from '../../shared/closing'

const closes = pgTable('night_closes', {
  day: text().primaryKey(), record: jsonb().$type<ClosingRecord>().notNull(),
})
export const createClosingRecords = sql`
  CREATE TABLE IF NOT EXISTS night_closes (day text PRIMARY KEY, record jsonb NOT NULL);
`

type Read = Pick<PgliteDatabase, 'select'>
export const hasCloses = sql`EXISTS (SELECT FROM ${closes})`

export async function requiresSignature(tx: Read, username: string) {
  const [pending] = await tx.select({ day: closes.day }).from(closes)
    .where(sql`${closes.record}->'preview'->>'secondSigner' = ${username} AND ${closes.record}->>'signature' IS NULL`)
    .limit(1)
  return Boolean(pending)
}

export async function readRecord(tx: Read, day: string) {
  const [row] = await tx.select().from(closes).where(eq(closes.day, day))
  return row?.record
}

export async function saveClose(tx: Pick<PgliteDatabase, 'insert'>, record: ClosingRecord) {
  await tx.insert(closes).values({ day: record.input.day, record })
}

export async function updateClose(tx: Pick<PgliteDatabase, 'update'>, record: ClosingRecord) {
  await tx.update(closes).set({ record }).where(eq(closes.day, record.input.day))
}

export async function priorCutoffs(tx: Pick<PgliteDatabase, 'execute'>) {
  const { rows } = await tx.execute<{ day: string; cutoff: string }>(sql`
    SELECT day, record->'preview'->>'cutoff' AS cutoff FROM ${closes} ORDER BY day DESC
  `)
  return rows
}

export async function latestCounts(tx: Pick<PgliteDatabase, 'execute'>) {
  const { rows } = await tx.execute<{ record: ClosingRecord }>(sql`
    SELECT record FROM ${closes} ORDER BY record->>'submittedAt' DESC, day DESC
  `)
  return rows
}
