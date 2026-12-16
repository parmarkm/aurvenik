import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ClosingRecord, ClosingStock } from '../../shared/closing'
import type { ShortageLocation } from '../../shared/shortages'
import { createShortages, shortages } from './shortageRows'

function discrepancy(record: ClosingRecord, row: ClosingStock, location: ShortageLocation) {
  const expected = row[location]
  const counted = record.input.counts[row.batch][location]
  // A pending loss still belongs to the physical book count. Hold only the additional gap.
  const quantity = expected - counted - (row.shortages?.[location].pending ?? 0)
  if (quantity <= 0) return []
  const evidence = {
    name: row.name, expected, counted, submissionId: record.input.id, day: record.input.day,
    reportedAt: record.submittedAt, reportedBy: record.submittedBy,
  }
  return [{ batch: row.batch, location, quantity, evidence }]
}

export async function reportShortages(tx: Pick<PgliteDatabase, 'insert'>, record: ClosingRecord) {
  const entries = record.preview.stock.flatMap(row => [
    ...discrepancy(record, row, 'bakery'), ...discrepancy(record, row, 'outlet'),
  ])
  if (entries.length) await tx.insert(shortages).values(entries)
}

// Pre-v0.1.42 counts had no decision or hold. The most recent physical count of each
// batch is the only one that can describe an outstanding gap during the upgrade.
async function importLatestCounts(tx: Pick<PgliteDatabase, 'execute' | 'insert'>) {
  const { rows } = await tx.execute<{ record: ClosingRecord }>(sql`
    SELECT record FROM night_closes ORDER BY record->>'submittedAt' DESC, day DESC
  `)
  const seen = new Set<number>()
  for (const { record } of rows) {
    const stock = record.preview.stock.filter(row => !seen.has(row.batch))
    for (const row of stock) seen.add(row.batch)
    await reportShortages(tx, { ...record, preview: { ...record.preview, stock } })
  }
}

export async function initializeShortages(db: PgliteDatabase) {
  await db.transaction(async tx => {
    const result = await tx.execute(sql`SELECT to_regclass('finished_shortages') AS existing`)
    if (result.rows[0].existing) return
    await tx.execute(createShortages)
    await importLatestCounts(tx)
  })
}
