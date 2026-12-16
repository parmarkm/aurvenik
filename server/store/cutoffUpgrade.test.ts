import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { expect, test } from 'vitest'
import { createClosingRecords } from './closing'
import { createClosing, initializeCutoffs, tradingSchedule } from './closingSettings'

async function legacyDatabase(db: PgliteDatabase) {
  await db.execute(createClosing)
  await db.execute(createClosingRecords)
  await db.execute(sql`INSERT INTO closing_settings VALUES ('store', '{"cutoff":"00:00","secondSigner":"owner"}')`)
}

async function saveDay(db: PgliteDatabase, day: string, cutoff: string) {
  const original = { preview: { day, cutoff, orders: 1, cash: 12000 }, signature: { by: 'owner' } }
  await db.execute(sql`INSERT INTO night_closes VALUES (${day}, ${JSON.stringify(original)}::jsonb)`)
  return { day, record: original }
}

async function schedule(db: PgliteDatabase, stamp: string) {
  const now = new Date(stamp + '+05:30')
  const result = await tradingSchedule(db, now)
  expect(result.current.start).toBe(result.previous.end)
  return result
}

test('upgrade recovers known boundaries once, keeping older signed records intact', async () => {
  const client = new PGlite()
  try {
    const db = drizzle(client)
    await legacyDatabase(db)
    const first = await saveDay(db, '2026-12-12', '02:00')
    const second = await saveDay(db, '2026-12-13', '02:00')
    await initializeCutoffs(db)
    const original = await schedule(db, '2026-12-14T01:30')
    expect(original.current).toMatchObject({ day: second.day, cutoff: '02:00', end: '2026-12-13T20:30:00.000Z' })
    expect(original.previous.day).toBe(first.day)
    expect(original.cutoffEffectiveDay).toBe('2026-12-15')
    await initializeCutoffs(db)
    expect(await schedule(db, '2026-12-14T01:30')).toEqual(original)
    const next = await schedule(db, '2026-12-14T02:00')
    expect(next.current).toMatchObject({ day: '2026-12-14', cutoff: '02:00', endCutoff: '00:00' })
    expect((await schedule(db, '2026-12-15T00:00')).previous).toEqual(next.current)
    const records = await db.execute(sql`SELECT * FROM night_closes ORDER BY day`)
    expect(records.rows).toEqual([first, second])
  } finally { await client.close() }
}, 30_000)

test('incompatible legacy closes keep their signatures and the earlier end is used for adjoining reports', async () => {
  const client = new PGlite()
  try {
    const db = drizzle(client)
    await legacyDatabase(db)
    const first = await saveDay(db, '2026-12-13', '02:00')
    const second = await saveDay(db, '2026-12-14', '00:00')
    await initializeCutoffs(db)
    expect((await schedule(db, '2026-12-14T01:59')).current.day).toBe(first.day)
    expect((await schedule(db, '2026-12-14T02:00')).current.day).toBe(second.day)
    const records = await db.execute(sql`SELECT * FROM night_closes ORDER BY day`)
    expect(records.rows).toEqual([first, second])
  } finally { await client.close() }
}, 30_000)
