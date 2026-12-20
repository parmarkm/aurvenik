import { insertBatch } from './batchRows'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { batchLocations } from '../../shared/batches'
import { batchStore, createBatches } from './batches'
import { initializeMovements } from './movementLog'
import { createShortages } from './shortageRows'

const day = '2026-12-14'
const at = day + 'T03:20:00Z'
const send = { operationId: randomUUID(), quantity: 6 }
const receipt = { operationId: randomUUID(), quantity: 2 }
const snapshot = {
  productId: 'bread', menuRevision: 0, recipeRevision: 1, name: 'Bread', quantity: 10,
  manufactured: day, days: 1, expiry: '2026-12-15', ingredients: [],
  output: { quantity: 10, manufactured: day, expiry: '2026-12-15' },
  dispatches: [{ ...send, dispatchedAt: at }],
  receipts: [{ ...receipt, receivedAt: at, fromDispatch: true as const }],
}

test('reserve existing IDs on upgrade once and leave original counts intact', async () => {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createBatches)
  await db.execute(createShortages)
  await insertBatch(db, { operationId: randomUUID(), fingerprint: 'old', snapshot })
  await initializeMovements(db)
  await initializeMovements(db)
  const batches = batchStore(db, () => day, () => new Date(at))
  const before = await batches.dispatch(1, send)
  expect(await batches.receive(1, receipt)).toEqual(before)
  expect(batchLocations(before)).toEqual({ bakery: 4, transit: 4, received: 2 })
  await expect(batches.dispatch(2, send)).rejects.toThrow('already used')
  await expect(batches.receive(1, { ...receipt, quantity: 1 })).rejects.toThrow('already used')
  const after = await batches.receive(1, { quantity: 4, operationId: randomUUID(), dispatchId: send.operationId })
  expect(batchLocations(after)).toEqual({ bakery: 4, transit: 0, received: 6 })
}, 30_000)
