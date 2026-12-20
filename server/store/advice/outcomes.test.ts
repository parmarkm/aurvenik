import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { WasteRecord } from '../../../shared/waste'
import { createBatches, insertBatch, changeBatch, type BatchRow } from '../batchRows'
import { readOutcomes } from './outcomes'

type Snapshot = BatchRow['snapshot']
const first = '2026-12-01'
const today = '2026-12-29'
const expiry = '2026-12-31'

function batch(changes: Partial<Snapshot> = {}) {
  const snapshot = {
    productId: 'bread', menuRevision: 0, recipeRevision: 1, name: 'Loaf', quantity: 10,
    manufactured: first, days: 30, expiry, ingredients: [], ...changes,
  }
  return { operationId: randomUUID(), fingerprint: 'test', snapshot }
}

function report(reportedAt: string, status: WasteRecord['status'], quantity = 1): WasteRecord {
  return { status, quantity, operationId: randomUUID(), location: 'bakery', reason: 'Fault', reportedAt, reportedBy: 'chef' }
}

async function fixture() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createBatches)
  return { db, load: () => db.transaction(tx => readOutcomes(tx, today)) }
}

test('separates planned and actual days, combines batches once, and ignores purchased lots and today', async () => {
  const { db, load } = await fixture()
  const next = '2026-12-02'
  const output = { quantity: 8, manufactured: next, expiry }
  const waste = [report(next + 'T10:30:00Z', 'approved'), report(next + 'T10:31:00Z', 'approved')]
  const purchase = { lot: 'F1', receivedBy: 'chef', receivedAt: next + 'T03:30:00Z' }
  for (const row of [
    batch({ output, waste }), batch({ quantity: 2 }), batch({ manufactured: next, output }),
    batch({ productId: 'cake', quantity: 3 }), batch({ purchase, output }),
    batch({ manufactured: '2026-11-30', output: { ...output, manufactured: first } }),
    batch({ manufactured: today, output: { ...output, manufactured: today } }),
  ]) await insertBatch(db, row)
  const result = await load()
  expect(result).toEqual(new Map([
    ['bread', new Map([
      [first, { planned: 12, produced: 8, waste: 0 }],
      [next, { planned: 10, produced: 16, waste: 2 }],
    ])],
    ['cake', new Map([[first, { planned: 3, produced: 0, waste: 0 }]])],
  ]))
  expect(await load()).toEqual(result)
}, 30_000)

test('approved waste counts on its original IST report day even for older output or a later approval', async () => {
  const { db, load } = await fixture()
  const manufactured = '2026-11-30'
  const waste = [
    report('2026-11-30T18:29:59.999Z', 'approved'), report('2026-11-30T18:30:00Z', 'approved', 2),
    report('2026-12-28T18:29:59.999Z', 'pending'), report('2026-12-28T18:30:00Z', 'approved'),
    report(first + 'T12:00:00Z', 'rejected'), report(first + 'T10:00:00Z', 'approved'),
  ]
  const { snapshot, ...id } = batch({ manufactured, output: { manufactured, quantity: 9, expiry }, waste })
  const { number } = await insertBatch(db, { ...id, snapshot })
  expect((await load()).get('bread')).toEqual(new Map([[first, { planned: 0, produced: 0, waste: 3 }]]))
  waste[2] = { ...waste[2], status: 'approved', decidedAt: today + 'T04:30:00Z', decidedBy: 'owner' }
  await changeBatch(db, number, { ...snapshot, waste })
  expect((await load()).get('bread')).toEqual(new Map([
    [first, { planned: 0, produced: 0, waste: 3 }],
    ['2026-12-28', { planned: 0, produced: 0, waste: 1 }],
  ]))
}, 30_000)
