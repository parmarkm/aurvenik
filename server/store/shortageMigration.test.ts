import { insertBatch } from './batchRows'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { expect, test } from 'vitest'
import type { ClosingInput, ClosingRecord } from '../../shared/closing'
import { createBatches } from './batches'
import { createClosingRecords } from './closing'
import { createMenu } from './products'
import { initializeShortages } from './reportShortages'
import { shortageStore } from './shortages'
import { stockStore } from './stock'
import { createStock } from './stockRows'

const clock = () => new Date('2026-12-17T09:00:00Z')

function batch() {
  const manufactured = '2026-12-15'
  const expiry = '2026-12-22'
  const at = manufactured + 'T09:00:00Z'
  return {
    operationId: randomUUID(), fingerprint: randomUUID(),
    snapshot: {
      productId: 'bread', name: 'Bread', menuRevision: 0, recipeRevision: 1, ingredients: [],
      quantity: 10, manufactured, days: 7, expiry, output: { quantity: 10, manufactured, expiry },
      dispatches: [{ operationId: randomUUID(), quantity: 7, dispatchedAt: at }],
      receipts: [{ operationId: randomUUID(), quantity: 7, receivedAt: at, fromDispatch: true as const }],
    },
  }
}

async function legacyClose(db: PgliteDatabase, day: string, counts: ClosingInput['counts']) {
  const stock = Object.keys(counts).map(number => ({
    batch: Number(number), name: 'Bread', produced: 10, sold: 0, bakery: 3, outlet: 7,
    transit: 0, waste: 0, pendingWaste: 0, reserved: 0,
  }))
  const version = 'b'.repeat(64)
  const record: ClosingRecord = {
    input: { id: randomUUID(), day, cash: 0, counts, version },
    preview: { day, cutoff: '02:00', secondSigner: 'owner', version, orders: 0, cash: 0, stock },
    submittedAt: day + 'T16:00:00Z', submittedBy: 'cashier',
    signature: { by: 'owner', at: day + 'T16:15:00Z' },
  }
  await db.execute(sql`INSERT INTO night_closes (day, record) VALUES (${day}, ${JSON.stringify(record)}::jsonb)`)
  return record
}

async function beforeUpgrade(db: PgliteDatabase) {
  await createMenu(db)
  await db.execute(createBatches)
  await db.execute(createClosingRecords)
  await db.execute(createStock)
  for (const row of [batch(), batch(), batch()]) await insertBatch(db, row)
  const first = await legacyClose(db, '2026-12-15', {
    1: { bakery: 3, outlet: 6 }, 2: { bakery: 2, outlet: 7 }, 3: { bakery: 3, outlet: 5 },
  })
  const second = await legacyClose(db, '2026-12-16', {
    1: { bakery: 3, outlet: 7 }, 2: { bakery: 3, outlet: 6 },
  })
  return [first, second]
}

test('upgrade imports just the latest count per batch and never restores a resolved shortage on restart', async () => {
  const client = new PGlite()
  try {
    const db = drizzle(client)
    const [first, second] = await beforeUpgrade(db)
    await initializeShortages(db)
    const stock = stockStore(db, () => '2026-12-17', async () => false)
    const reviews = shortageStore(db, clock)
    const rows = await reviews.list()
    expect(rows).toHaveLength(2)
    const current = rows.find(row => row.batch === 2)!
    expect(current).toMatchObject({ submissionId: second.input.id, location: 'outlet', quantity: 1, status: 'pending' })
    expect(rows.find(row => row.batch === 3)).toMatchObject({ submissionId: first.input.id, location: 'outlet', quantity: 2 })
    expect((await stock.read()).bread).toMatchObject({ bakery: 9, outlet: 18 })
    await reviews.decide({ number: current.number, operationId: randomUUID(), decision: 'found', reason: 'Second shelf' }, 'owner')
    await initializeShortages(db)
    expect(await reviews.list()).toHaveLength(2)
    expect((await stock.read()).bread).toMatchObject({ bakery: 9, outlet: 19 })
    const saved = await db.execute(sql`SELECT record FROM night_closes ORDER BY day`)
    expect(saved.rows.map(row => row.record)).toEqual([first, second])
  } finally { await client.close() }
}, 30_000)
