import { write } from './activity/context'
import { desc, eq, lte, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { defaultClosingSettings, type ClosingSettings } from '../../shared/closing'
import { shiftDay, tradingWindow } from './tradingDay'

type Read = Pick<PgliteDatabase, 'select'>
type Write = Pick<PgliteDatabase, 'select' | 'insert' | 'delete' | 'execute'>

const config = pgTable('closing_settings', {
  id: text().primaryKey(), value: jsonb().$type<ClosingSettings>().notNull(),
})
export const createClosing = sql`
  CREATE TABLE IF NOT EXISTS closing_settings (id text PRIMARY KEY, value jsonb NOT NULL)
`

export async function readClosingSettings(tx: Read) {
  const [row] = await tx.select().from(config).where(eq(config.id, 'store'))
  return row?.value ?? defaultClosingSettings
}

const baseline = '0001-01-01'
const changes = pgTable('trading_cutoffs', {
  day: text().primaryKey(), cutoff: text().notNull(),
})

// Older versions retained the cutoff in each submitted close but had no settings history.
// Recover both known boundaries. In a legacy conflict the earlier close keeps its end.
async function legacyBoundaries(tx: Write, initial: string) {
  const { rows } = await tx.execute<{ day: string; cutoff: string }>(sql`
    SELECT day, record->'preview'->>'cutoff' AS cutoff FROM night_closes ORDER BY day DESC
  `)
  const dates = new Map([[baseline, initial]])
  for (const { day, cutoff } of rows) {
    dates.set(day, cutoff)
    dates.set(shiftDay(day, 1), cutoff)
    const after = shiftDay(day, 2)
    if (!dates.has(after)) dates.set(after, initial)
  }
  const result: { day: string; cutoff: string }[] = []
  for (const [day, cutoff] of [...dates].sort(([a], [b]) => a.localeCompare(b))) {
    if (result.at(-1)?.cutoff !== cutoff) result.push({ day, cutoff })
  }
  return result
}

export async function initializeCutoffs(db: PgliteDatabase) {
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS trading_cutoffs (day text PRIMARY KEY, cutoff text NOT NULL)`)
    if ((await tx.select().from(changes).limit(1)).length) return
    const { cutoff } = await readClosingSettings(tx)
    await tx.insert(changes).values(await legacyBoundaries(tx, cutoff))
  })
}

export async function tradingSchedule(tx: Read, now: Date) {
  const calendar = tradingWindow(now, '00:00').day
  // At most four distinct dates can follow the earliest boundary we need (calendar minus two).
  const rows = await tx.select().from(changes).where(lte(changes.day, shiftDay(calendar, 2)))
    .orderBy(desc(changes.day)).limit(5)
  function cutoff(day: string) {
    const change = rows.find(row => row.day <= day)
    if (!change) throw new Error('Missing trading day configuration.')
    return change.cutoff
  }
  const current = tradingWindow(now, cutoff)
  const previous = tradingWindow(now, cutoff, true)
  const cutoffEffectiveDay = rows[0].day > current.day ? rows[0].day : undefined
  return { current, previous, cutoffEffectiveDay }
}

async function scheduleChange(tx: Write, now: Date, cutoff: string) {
  const { rows } = await tx.execute<{ started: boolean }>(sql`
    SELECT EXISTS (SELECT FROM counter_sales) OR EXISTS (SELECT FROM night_closes) AS started
  `)
  const { current } = await tradingSchedule(tx, now)
  // Keep both boundaries of the open day. The following day bridges to the requested time.
  const day = rows[0].started ? shiftDay(current.day, 2) : baseline
  if (rows[0].started && cutoff === (current.endCutoff ?? current.cutoff)) {
    await tx.delete(changes).where(eq(changes.day, day))
    return
  }
  await tx.insert(changes).values({ day, cutoff }).onConflictDoUpdate({ target: changes.day, set: { cutoff } })
}

export function saveClosingSettings(db: PgliteDatabase, clock: () => Date, value: ClosingSettings) {
  return write(db, async tx => {
    const previous = await readClosingSettings(tx)
    if (previous.cutoff !== value.cutoff) await scheduleChange(tx, clock(), value.cutoff)
    await tx.insert(config).values({ id: 'store', value }).onConflictDoUpdate({ target: config.id, set: { value } })
    return value
  })
}
