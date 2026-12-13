import type { ProductionScheduleInput } from '../../shared/productionSchedule'
import { createHash } from 'node:crypto'
import { desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  BatchError, batchInputSchema, expiryDate, batchLocations, type OutletReceiptInput, type BatchBook, type BatchInput, type BatchPlan,
} from '../../shared/batches'
import { blockedWaste } from '../../shared/waste'
import { linkDispatch } from '../../shared/replenishment'
import type { MenuData } from '../../shared/products'
import type { Recipe } from '../../shared/recipes'
import { readMenu } from './products'
import { readRecipe } from './recipes'

type BusinessDay = () => string
type Snapshot = Omit<BatchPlan, 'operationId' | 'number'>

export const plans = pgTable('counter_batch_plans', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  snapshot: jsonb('snapshot').$type<Snapshot>().notNull(),
})

export const createBatches = sql`
  CREATE TABLE IF NOT EXISTS counter_batch_plans (
    number serial PRIMARY KEY,
    operation_id text NOT NULL UNIQUE,
    fingerprint text NOT NULL,
    snapshot jsonb NOT NULL
  )
`

function plan({ operationId, number, snapshot }: typeof plans.$inferSelect): BatchPlan {
  return { operationId, number, ...snapshot }
}

async function read(db: PgliteDatabase, day: BusinessDay): Promise<BatchBook> {
  const rows = await db.select().from(plans).orderBy(desc(plans.number))
  return { today: day(), plans: rows.map(plan) }
}

function productName(input: BatchInput, menu: MenuData) {
  if (menu.revision !== input.menuRevision) {
    throw new BatchError('The menu changed. Review the batch again.', 409)
  }
  const product = menu.products.find(item => item.id === input.productId)
  if (!product) throw new BatchError('Choose a menu item.', 400)
  if (!product.active) throw new BatchError('Restore the archived item before planning a batch.', 409)
  return product.name
}

function snapshot(input: BatchInput, name: string, recipe?: Recipe): Snapshot {
  const { productId, menuRevision, recipeRevision, quantity, manufactured, days } = input
  if (!recipe) throw new BatchError('Save a recipe for this item first.', 400)
  if (recipe.revision !== recipeRevision) {
    throw new BatchError('The recipe changed. Review the latest ingredients.', 409)
  }
  // Recipe yield is unknown. Preserve the ingredient list at the reviewed
  // revision without inferring ingredient use from the number of packets.
  return {
    productId, menuRevision, recipeRevision, quantity, manufactured, days, name,
    expiry: expiryDate(manufactured, days),
    ingredients: recipe.ingredients,
  }
}

function replay(prior: typeof plans.$inferSelect, fingerprint: string) {
  if (prior.fingerprint !== fingerprint) throw new BatchError('This batch ID was already used.', 409)
  return plan(prior)
}

async function save(db: PgliteDatabase, input: BatchInput, day: BusinessDay): Promise<BatchPlan> {
  const parsed = batchInputSchema.safeParse(input)
  if (!parsed.success) throw new BatchError('Check the item, packet count, date and shelf life.', 400)
  const data = parsed.data
  const { operationId } = data
  const fingerprint = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  // Serialized PGlite transactions resolve retries before checking the current
  // business day or reviewing the latest menu and recipe.
  return db.transaction(async tx => {
    const [prior] = await tx.select().from(plans).where(eq(plans.operationId, operationId))
    if (prior) return replay(prior, fingerprint)
    if (data.manufactured !== day()) throw new BatchError('Use today’s date and review the batch again.', 409)
    const name = productName(data, await readMenu(tx))
    const recipe = await readRecipe(tx, data.productId)
    const [row] = await tx.insert(plans).values({
      operationId, fingerprint, snapshot: snapshot(data, name, recipe),
    }).returning()
    if (!row) throw new Error('Missing batch after save.')
    return plan(row)
  })
}

async function complete(db: PgliteDatabase, number: number, quantity: number, day: BusinessDay) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row) throw new BatchError('Saved batch plan not found.', 400)
    const prior = row.snapshot.output
    if (prior) {
      if (prior.quantity !== quantity) throw new BatchError('Output has already been recorded.', 409)
      return plan(row)
    }
    const manufactured = day()
    const output = { quantity, manufactured, expiry: expiryDate(manufactured, row.snapshot.days) }
    const [saved] = await tx.update(plans).set({ snapshot: { ...row.snapshot, output } })
      .where(eq(plans.number, number)).returning()
    return plan(saved)
  })
}

function withDispatch(snapshot: Snapshot, input: OutletReceiptInput, dispatchedAt: string): Snapshot {
  const { updated, links } = linkDispatch(snapshot.replenishments ?? [], input.quantity)
  return {
    ...snapshot, replenishments: updated,
    dispatches: [...(snapshot.dispatches ?? []), { ...input, dispatchedAt, requests: links }],
  }
}

async function move(
  db: PgliteDatabase, number: number, input: OutletReceiptInput, day: BusinessDay, clock: () => Date, kind: 'dispatch' | 'receive',
) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row?.snapshot.output) throw new BatchError('Record actual production before receiving stock.', 409)
    const snapshot = row.snapshot
    const history = kind === 'dispatch' ? snapshot.dispatches : snapshot.receipts
    const prior = history?.find(item => item.operationId === input.operationId)
    if (prior) {
      if (prior.quantity !== input.quantity) throw new BatchError('This movement ID was already used.', 409)
      return plan(row)
    }
    if (row.snapshot.output.expiry < day()) throw new BatchError('This batch has expired.', 409)
    const { bakery, transit } = batchLocations(snapshot)
    if (input.quantity > (kind === 'dispatch' ? bakery - blockedWaste(snapshot, 'bakery') : transit)) {
      throw new BatchError(kind === 'dispatch' ? 'The bakery has fewer units left.' : 'Receive only units dispatched from the bakery.', 409)
    }
    const at = clock().toISOString()
    const updated: Snapshot = kind === 'dispatch'
      ? withDispatch(snapshot, input, at)
      : { ...snapshot, receipts: [...(snapshot.receipts ?? []), { ...input, receivedAt: at, fromDispatch: true }] }
    const [saved] = await tx.update(plans).set({ snapshot: updated })
      .where(eq(plans.number, number)).returning()
    return plan(saved)
  })
}

async function schedule(db: PgliteDatabase, number: number, input: ProductionScheduleInput, clock: () => Date) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row) throw new BatchError('Saved batch plan not found.', 400)
    const prior = row.snapshot.production
    const expectedReadyAt = new Date(input.expectedReadyAt).toISOString()
    if (prior?.expectedReadyAt === expectedReadyAt) return plan(row)
    if (row.snapshot.output) throw new BatchError('Output has already been recorded.', 409)
    if ((prior?.revision ?? 0) !== input.revision) throw new BatchError('The ready time changed. Reopen the batch and review it.', 409)
    const now = clock()
    if (Date.parse(expectedReadyAt) <= now.getTime()) throw new BatchError('Choose an expected ready time in the future.', 400)
    const updatedAt = now.toISOString()
    const production = { expectedReadyAt, revision: input.revision + 1, startedAt: prior?.startedAt ?? updatedAt, updatedAt }
    const [saved] = await tx.update(plans).set({ snapshot: { ...row.snapshot, production } }).where(eq(plans.number, number)).returning()
    return plan(saved)
  })
}

export function batchStore(db: PgliteDatabase, day: BusinessDay, clock: () => Date) {
  return {
    day,
    schedule: (number: number, input: ProductionScheduleInput) => schedule(db, number, input, clock),
    receive: (number: number, input: OutletReceiptInput) => move(db, number, input, day, clock, 'receive'),
    dispatch: (number: number, input: OutletReceiptInput) => move(db, number, input, day, clock, 'dispatch'),
    complete: (number: number, quantity: number) => complete(db, number, quantity, day),
    read: () => read(db, day),
    save: (input: BatchInput) => save(db, input, day),
  }
}
