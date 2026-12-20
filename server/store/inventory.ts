import { write } from './activity/context'
import { createHash } from 'node:crypto'
import { asc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  measuredInventorySchema, type InventoryInput, type InventoryMovement, type InventoryReview,
  type InventoryView, type MaterialNeed,
} from '../../shared/inventory'
import { MaterialError } from '../../shared/materials'
import { balances, delivery, identity } from './inventoryBalances'
import { reviewEffect } from './inventoryReview'
import { inventoryLots, lotAllocator } from './materialLots'
import type { MaterialBill } from '../../shared/materialBills'
import { readMaterialBills } from './materialBillsRows'
import { supplyProjection } from './supplyProjection'
import { readReceipts } from './receiptRows'

type Effect = { movements: InventoryMovement[]; review?: InventoryReview }
type Reader = Pick<PgliteDatabase, 'select'>
type Writer = Pick<PgliteDatabase, 'select' | 'insert'>

const entries = pgTable('production_inventory_entries', {
  sequence: serial().primaryKey(),
  id: text().unique().notNull(),
  actor: text().notNull(),
  fingerprint: text().notNull(),
  effect: jsonb().$type<Effect>().notNull(),
})

export const createInventory = sql`
  CREATE TABLE IF NOT EXISTS production_inventory_entries (
    sequence serial PRIMARY KEY, id text NOT NULL UNIQUE, actor text NOT NULL,
    fingerprint text NOT NULL, effect jsonb NOT NULL
  )
`

function hash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export async function readInventory(tx: Reader, now: Date, bills?: MaterialBill[], siteId?: string): Promise<InventoryView> {
  const receipts = await readReceipts(tx)
  const rows = await tx.select().from(entries).orderBy(asc(entries.sequence))
  const reports = new Map<string, InventoryReview>()
  const site = await supplyProjection(tx, siteId)
  const movements = [...receipts.map(delivery), ...site.movements]
  for (const { effect: { review, movements: changes } } of rows) {
    if (review) reports.set(review.operationId, review)
    movements.push(...site.include(changes))
  }
  const changes = [receipts.map(row => row.operationId), rows.map(row => row.id)]
  if (site.revisions.length) changes.push(site.revisions)
  const reviews = site.reviews([...reports.values()].reverse())
  const stock = balances(movements, reviews)
  movements.reverse().sort((a, b) => b.at.localeCompare(a.at))
  const view = { balances: stock, movements, reviews }
  if (!site.lots.length && !receipts.some(row => row.billId)) return { ...view, revision: hash(changes) }
  const posted = inventoryLots(view, bills ?? await readMaterialBills(tx), now, site.lots)
  const expired = posted.lots.filter(lot => lot.expired && lot.remaining > 0).map(lot => lot.receiptId)
  return { ...view, ...posted, revision: hash([...changes, expired]) }
}

async function replay(tx: Reader, id: string, actor: string, fingerprint: string) {
  const [prior] = await tx.select().from(entries).where(eq(entries.id, id))
  if (prior && (prior.actor !== actor || prior.fingerprint !== fingerprint)) {
    throw new MaterialError('This stock operation was already used for a different request.', 409)
  }
  return prior?.effect
}

async function save(db: PgliteDatabase, command: InventoryInput, actor: string, clock: () => Date) {
  const parsed = measuredInventorySchema.safeParse(command)
  if (!parsed.success) throw new MaterialError('Check the inventory report or decision.', 400)
  const input = parsed.data
  const id = input.operationId
  const fingerprint = hash(input)
  return write(db, async tx => {
    // Immutable effects preserve the original report even after an admin reviews it.
    const prior = await replay(tx, id, actor, fingerprint)
    if (prior?.review) return prior.review
    const now = clock()
    const view = await readInventory(tx, now)
    if (view.revision !== input.revision) throw new MaterialError('Stock changed. Refresh inventory and review again.', 409)
    const effect = reviewEffect(view, input, actor, now.toISOString())
    await tx.insert(entries).values({ id, actor, fingerprint, effect })
    return effect.review
  })
}

// Share one allocator across all items in a transaction, including shared ingredients.
export function usageAllocator(view: InventoryView) {
  const available = new Map(view.balances.map(row => [identity(row), row.available]))
  const blocked = new Set(view.balances.filter(row => row.expired || row.pending).map(identity))
  const allocate = lotAllocator(view)
  return (need: MaterialNeed) => {
    if (!Number.isSafeInteger(need.quantity) || need.quantity <= 0) throw new MaterialError('Invalid material quantity.', 400)
    const key = identity(need)
    const remaining = Math.round(((available.get(key) ?? 0) - need.quantity) * 1000) / 1000
    available.set(key, remaining)
    return { remaining, blocked: blocked.has(key), picks: allocate.production(need) }
  }
}

function usage(view: InventoryView, needs: MaterialNeed[], batch: number, reason: string | undefined, actor: string, at: string) {
  const allocate = usageAllocator(view)
  return needs.map(need => {
    const { kind, name, quantity } = need
    const { remaining, blocked, picks } = allocate(need)
    if (remaining < 0 && blocked) {
      throw new MaterialError(name + ' has expired or held stock. Review available materials before production.', 409)
    }
    if (remaining < 0 && !reason) throw new MaterialError('Insufficient ' + name + '. Review stock and record a reason to proceed.', 409)
    return { type: 'use' as const, kind, name, quantity: -quantity, actor, at, batch,
      ...(reason ? { reason } : {}), ...(picks.length ? { picks } : {}) }
  })
}

export async function postUsage(
  tx: Writer, id: string, actor: string, input: unknown, plan: () => Promise<InventoryMovement[]>,
) {
  const fingerprint = hash(input)
  const prior = await replay(tx, id, actor, fingerprint)
  if (prior) return prior.movements
  const movements = await plan()
  if (movements.length) await tx.insert(entries).values({ id, actor, fingerprint, effect: { movements } })
  return movements
}

// Called inside the same transaction that first puts the batch into production.
export async function consume(
  tx: Writer, batch: number, requirements: MaterialNeed[], reason: string | undefined, actor: string, at: string,
  inventoryRevision?: string,
) {
  const id = 'batch:' + batch
  const note = reason?.trim()
  const input = [requirements.map(line => [line.kind, line.name, line.quantity]), note]
  if (inventoryRevision) input.push(inventoryRevision)
  await postUsage(tx, id, actor, input, async () => {
    const view = await readInventory(tx, new Date(at))
    if (note && inventoryRevision !== view.revision) {
      throw new MaterialError('Stock changed. Review the shortages and enter a new reason to proceed.', 409)
    }
    return usage(view, requirements, batch, note, actor, at)
  })
}

export function inventoryStore(db: PgliteDatabase, clock: () => Date) {
  return {
    read: () => db.transaction(tx => readInventory(tx, clock())),
    save: (input: InventoryInput, actor: string) => save(db, input, actor, clock),
  }
}

export async function recordSupplierReturn(
  tx: Pick<PgliteDatabase, 'insert'>, operationId: string, actor: string, fingerprint: string, movement: InventoryMovement,
) {
  await tx.insert(entries).values({
    id: 'return:' + operationId, actor, fingerprint, effect: { movements: [movement] },
  })
}

export const inventoryMaterials = sql`
  SELECT movement->>'kind', movement->>'name'
    FROM ${entries}, jsonb_array_elements(effect->'movements') movement
  UNION ALL SELECT effect#>>'{review,kind}', effect#>>'{review,name}' FROM ${entries}
`
