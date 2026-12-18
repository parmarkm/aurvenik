import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { sql } from 'drizzle-orm'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from '../index'
import { write } from './context'
import { activityStore, installActivity } from './index'

async function database() {
  const dir = await mkdtemp(join(tmpdir(), 'audit-transaction-'))
  const store = await openStore(dir)
  await store.close()
  const client = new PGlite(dir)
  const db = drizzle(client)
  onTestFinished(async () => { await client.close(); await rm(dir, { recursive: true, force: true }) })
  await db.execute(sql`CREATE TABLE IF NOT EXISTS counter_cart_actions (
    command text PRIMARY KEY, order_id text NOT NULL, actor text NOT NULL,
    acted_at text NOT NULL, previous text NOT NULL, reason text, result jsonb NOT NULL
  )`)
  await installActivity(db, () => new Date('2026-12-14T10:00Z'))
  return { db, log: activityStore(db) }
}

test('a cart release and its activity roll back together, including the server audit context', async () => {
  const { db, log } = await database()
  const command = randomUUID()
  const release = sql`INSERT INTO counter_cart_actions VALUES (
    ${command}, ${randomUUID()}, 'owner', '2026-12-14T10:00Z', ${randomUUID()}, 'Left before payment',
    '{"allocation":[{"batch":5,"quantity":2}]}'::jsonb
  )`
  await expect(write(db, async tx => {
    await tx.execute(release)
    expect((await activityStore(tx).read({ search: '' })).events).toHaveLength(1)
    throw new Error('Interrupted')
  })).rejects.toThrow('Interrupted')
  expect((await log.read({ search: '' })).events).toEqual([])
  await write(db, tx => tx.execute(release))
  expect((await log.read({ search: 'Batch #5' })).events).toMatchObject([
    { actor: 'owner', action: 'Cart released', details: expect.stringContaining('Left before payment') },
  ])
  expect((await log.read({ search: command })).events).toHaveLength(1)
  expect((await log.read({ search: 'batch #50' })).events).toEqual([])
}, 60_000)

test('cursor pages stay disjoint when newer activity arrives and no-op settings remain silent', async () => {
  const { db, log } = await database()
  for (let i = 0; i < 27; i++) {
    await write(db, tx => tx.execute(sql`INSERT INTO closing_settings VALUES ('store', ${JSON.stringify({ cutoff: '00:00', secondSigner: 'sam' + i })}::jsonb)
      ON CONFLICT (id) DO UPDATE SET value = excluded.value`))
  }
  const newest = await log.read({ search: '' })
  expect(newest).toMatchObject({ more: true })
  expect(newest.events).toHaveLength(25)
  await write(db, tx => tx.execute(sql`UPDATE closing_settings SET value = value`))
  expect(await log.read({ search: '' })).toEqual(newest)
  await write(db, tx => tx.execute(sql`UPDATE closing_settings SET value = '{"cutoff":"01:00"}'::jsonb`))
  const older = await log.read({ search: '', before: newest.events.at(-1)!.number })
  expect(older.more).toBe(false)
  expect(older.events).toHaveLength(2)
  expect(older.events[1].details).toContain('sam0')
}, 60_000)
