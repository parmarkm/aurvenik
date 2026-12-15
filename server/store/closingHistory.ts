import { asc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ClosingRecord } from '../../shared/closing'

const history = pgTable('night_close_history', {
  sequence: serial('sequence').primaryKey(),
  day: text('day').notNull(),
  record: jsonb('record').$type<ClosingRecord>().notNull(),
})

export const createClosingHistory = sql`
  CREATE TABLE IF NOT EXISTS night_close_history (
    sequence serial PRIMARY KEY, day text NOT NULL, record jsonb NOT NULL
  )
`

export async function earlierCloses(tx: Pick<PgliteDatabase, 'select'>, day: string) {
  const rows = await tx.select({ record: history.record }).from(history)
    .where(eq(history.day, day)).orderBy(asc(history.sequence))
  return rows.map(row => row.record)
}

// Append only. Archive in the transaction that installs the new count.
export async function archiveClose(tx: Pick<PgliteDatabase, 'insert'>, record: ClosingRecord) {
  await tx.insert(history).values({ day: record.input.day, record })
}
