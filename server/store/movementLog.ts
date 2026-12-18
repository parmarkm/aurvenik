import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { BatchError, type BatchPlan, type OutletReceiptInput } from '../../shared/batches'

export type Transfer = { input: OutletReceiptInput; actor: string; kind: 'dispatch' | 'receive' }

export const movements = pgTable('counter_transfer_commands', {
  operationId: text('operation_id').primaryKey(),
  batch: integer('batch').notNull(),
  actor: text('actor'),
  action: text('action'),
  fingerprint: text('fingerprint'),
  result: jsonb('result').$type<BatchPlan>(),
})

// Reserve pre-upgrade operation IDs without inventing actors or historical snapshots.
export async function initializeMovements(db: PgliteDatabase) {
  await db.transaction(async tx => {
    const table = await tx.execute(sql`SELECT to_regclass('counter_transfer_commands') IS NOT NULL AS present`)
    if (table.rows[0].present) return
    await tx.execute(sql`CREATE TABLE counter_transfer_commands (
      operation_id text PRIMARY KEY, batch integer NOT NULL,
      actor text, action text, fingerprint text, result jsonb
    )`)
    await tx.execute(sql`
      INSERT INTO counter_transfer_commands (operation_id, batch)
      SELECT item->>'operationId', p.number FROM counter_batch_plans p
      CROSS JOIN LATERAL jsonb_array_elements(
        COALESCE(p.snapshot->'dispatches','[]'::jsonb) || COALESCE(p.snapshot->'receipts','[]'::jsonb)
      ) AS item WHERE item->>'operationId' IS NOT NULL ON CONFLICT DO NOTHING`)
  })
}

export function movementKey(batch: number, { input, actor, kind }: Transfer) {
  const { operationId, dispatchId, quantity, pieces, expectedRemaining } = input
  const payload = [batch, actor, kind, quantity, dispatchId, pieces, expectedRemaining]
  const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  return { operationId, fingerprint, actor, action: kind, batch }
}

export async function previousMovement(tx: Pick<PgliteDatabase, 'select'>, key: ReturnType<typeof movementKey>) {
  const [prior] = await tx.select().from(movements).where(eq(movements.operationId, key.operationId))
  if (prior && (prior.batch !== key.batch || (prior.fingerprint && prior.fingerprint !== key.fingerprint))) {
    throw new BatchError('This movement ID was already used.', 409)
  }
  return prior
}
