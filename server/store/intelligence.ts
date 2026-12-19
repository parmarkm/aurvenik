import { sql } from 'drizzle-orm'
import { integer, jsonb, pgTable } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Snapshot } from '../../shared/intelligence/report'
import { intelligenceSignals } from '../../shared/intelligence/signals'
import { captureForecast } from './advice/capture'
import { readMaterialBook } from './materialBook'

// Keep one complete report for recovery. Historical forecasts have their own immutable keys.
const reports = pgTable('intelligence_report', {
  id: integer().primaryKey(),
  snapshot: jsonb().$type<Snapshot>().notNull(),
})

export const createReport = sql`
  CREATE TABLE IF NOT EXISTS intelligence_report (
    id integer PRIMARY KEY CHECK (id = 1), snapshot jsonb NOT NULL
  )
`

async function check(tx: PgliteDatabase, now: Date) {
  const book = await readMaterialBook(tx, now)
  const { today, asOf, rows } = await captureForecast(tx, now, book)
  const snapshot: Snapshot = {
    today, asOf, products: rows.length, materials: book.forecast.rows.length,
    signals: intelligenceSignals(rows, book),
  }
  await tx.insert(reports).values({ id: 1, snapshot }).onConflictDoUpdate({
    target: reports.id, set: { snapshot },
  })
  return snapshot
}

export function intelligenceStore(db: PgliteDatabase, clock: () => Date) {
  return {
    clock,
    check: () => db.transaction(tx => check(tx, clock())),
    latest: async (): Promise<Snapshot | undefined> => (await db.select().from(reports))[0]?.snapshot,
  }
}
