import { write } from './activity/context'
import type { LabelRequest } from '../../shared/batchLabel'
import { requestLabel } from './batchLabel'
import type { ProductionScheduleInput } from '../../shared/productionSchedule'
import { createHash } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { plans } from './batchRows'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  availableBakery, BatchError, batchInputSchema, expiryDate, batchLocations, type BatchOutputInput, type OutletReceiptInput, type BatchBook, type BatchInput, type BatchPlan,
} from '../../shared/batches'
import { batchBalances, includeShortages, shortageTotals } from './shortageRows'
import { linkDispatch } from '../../shared/replenishment'
import type { MenuData } from '../../shared/products'
import type { Recipe } from '../../shared/recipes'
import { readMenu } from './products'
import { readRecipe } from './recipes'
import { complete, schedule, type ProductionChange } from './production'

type BusinessDay = () => string
type Snapshot = Omit<BatchPlan, 'operationId' | 'number'>

export { createBatches, plans } from './batchRows'

function plan({ operationId, number, snapshot }: typeof plans.$inferSelect): BatchPlan {
  return { operationId, number, ...snapshot }
}

async function read(db: PgliteDatabase, day: BusinessDay): Promise<BatchBook> {
  return db.transaction(async tx => {
    const rows = await tx.select().from(plans).orderBy(desc(plans.number))
    return { today: day(), plans: (await batchBalances(tx, rows)).map(plan) }
  })
}

function productName(input: BatchInput, menu: MenuData) {
  if (menu.revision !== input.menuRevision) {
    throw new BatchError('The menu changed. Review the batch again.', 409)
  }
  const product = menu.products.find(item => item.id === input.productId)
  if (!product) throw new BatchError('Choose a menu item.', 400)
  if (!product.active) throw new BatchError('Restore the archived item before planning a batch.', 409)
  if (product.stockMode && product.stockMode !== 'batch') {
    throw new BatchError('Choose an item with the Bakery batch stock rule.', 400)
  }
  return product.name
}

function snapshot(input: BatchInput, name: string, recipe?: Recipe): Snapshot {
  const { productId, menuRevision, recipeRevision, quantity, manufactured, days } = input
  if (!recipe) throw new BatchError('Save a recipe for this item first.', 400)
  if (recipe.revision !== recipeRevision) {
    throw new BatchError('The recipe changed. Review the latest ingredients.', 409)
  }
  // Keep the reviewed recipe revision and yield with the plan.
  return {
    productId, menuRevision, recipeRevision, quantity, manufactured, days, name,
    expiry: expiryDate(manufactured, days),
    ingredients: recipe.ingredients,
    ...(recipe.packaging ? { packaging: recipe.packaging } : {}),
    ...(recipe.yieldUnits ? { yieldUnits: recipe.yieldUnits } : {}),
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
  return write(db, async tx => {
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

async function recordProduction(db: PgliteDatabase, number: number, change: ProductionChange) {
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row) throw new BatchError('Saved batch plan not found.', 400)
    if (row.snapshot.purchase) throw new BatchError('Purchased lots cannot be produced in the bakery.', 409)
    const current = plan(row)
    const update = await change(tx, current)
    if (!update) return current
    const [saved] = await tx.update(plans).set({ snapshot: { ...row.snapshot, ...update } })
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

function checkMovement(snapshot: Snapshot, input: OutletReceiptInput, kind: 'dispatch' | 'receive', day: string) {
  if (snapshot.output && snapshot.output.expiry < day) throw new BatchError('This batch has expired.', 409)
  const remaining = kind === 'dispatch' ? availableBakery(snapshot) : batchLocations(snapshot).transit
  if (input.quantity > remaining) {
    throw new BatchError(kind === 'dispatch' ? 'The bakery has fewer units left.' : 'Receive only units dispatched from the bakery.', 409)
  }
}

async function move(
  db: PgliteDatabase, number: number, input: OutletReceiptInput, day: BusinessDay, clock: () => Date, kind: 'dispatch' | 'receive',
) {
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row?.snapshot.output) throw new BatchError('Record actual production before receiving stock.', 409)
    if (row.snapshot.purchase) throw new BatchError('Purchased stock is already at the outlet.', 409)
    const snapshot = row.snapshot
    const balances = (await shortageTotals(tx, number)).get(number)
    const history = kind === 'dispatch' ? snapshot.dispatches : snapshot.receipts
    const prior = history?.find(item => item.operationId === input.operationId)
    if (prior) {
      if (prior.quantity !== input.quantity) throw new BatchError('This movement ID was already used.', 409)
      return includeShortages(plan(row), balances)
    }
    checkMovement(includeShortages(snapshot, balances), input, kind, day())
    const at = clock().toISOString()
    const updated: Snapshot = kind === 'dispatch'
      ? withDispatch(snapshot, input, at)
      : { ...snapshot, receipts: [...(snapshot.receipts ?? []), { ...input, receivedAt: at, fromDispatch: true }] }
    const [saved] = await tx.update(plans).set({ snapshot: updated })
      .where(eq(plans.number, number)).returning()
    return includeShortages(plan(saved), balances)
  })
}

export function batchStore(db: PgliteDatabase, day: BusinessDay, clock: () => Date) {
  return {
    day,
    label: (number: number, input: LabelRequest, actor: string) =>
      recordProduction(db, number, requestLabel(input, actor, clock)),
    schedule: (number: number, input: ProductionScheduleInput, actor = 'local-demo') =>
      recordProduction(db, number, schedule(input, { actor, clock })),
    receive: (number: number, input: OutletReceiptInput) => move(db, number, input, day, clock, 'receive'),
    dispatch: (number: number, input: OutletReceiptInput) => move(db, number, input, day, clock, 'dispatch'),
    complete: (number: number, output: number | BatchOutputInput, actor = 'local-demo', shortageReason?: string, inventoryRevision?: string) => {
      const input = typeof output === 'number' ? { quantity: output, shortageReason, inventoryRevision } : output
      return recordProduction(db, number, complete(input, { actor, clock }))
    },
    read: () => read(db, day),
    save: (input: BatchInput) => save(db, input, day),
  }
}
