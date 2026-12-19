import { write } from './activity/context'
import type { LabelRequest } from '../../shared/batchLabel'
import { requestLabel } from './batchLabel'
import type { ProductionScheduleInput } from '../../shared/productionSchedule'
import { createHash } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { plans } from './batchRows'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  BatchError, batchInputSchema, expiryDate, type BatchOutputInput, type OutletReceiptInput, type BatchBook, type BatchInput, type BatchPlan,
} from '../../shared/batches'
import { batchBalances } from './shortageRows'
import { moveStock } from './stockMovement'
import type { MenuData } from '../../shared/products'
import { batchQuantityIssue } from '../../shared/recipeYield'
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
  const issue = batchQuantityIssue(quantity, recipe.yieldUnits)
  if (issue || !recipe.yieldUnits) throw new BatchError(issue ?? 'Set the recipe yield.', 400)
  return {
    productId, menuRevision, recipeRevision, quantity, manufactured, days, name,
    expiry: expiryDate(manufactured, days),
    ingredients: recipe.ingredients,
    ...(recipe.packaging ? { packaging: recipe.packaging } : {}),
    yieldUnits: recipe.yieldUnits, recipeRuns: quantity / recipe.yieldUnits,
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

export function batchStore(db: PgliteDatabase, day: BusinessDay, clock: () => Date) {
  return {
    day,
    label: (number: number, input: LabelRequest, actor: string) =>
      recordProduction(db, number, requestLabel(input, actor, clock)),
    schedule: (number: number, input: ProductionScheduleInput, actor = 'local-demo') =>
      recordProduction(db, number, schedule(input, { actor, clock })),
    receive: (number: number, input: OutletReceiptInput, actor = 'local-demo') =>
      moveStock(db, number, { input, actor, kind: 'receive' }, { day, clock }),
    dispatch: (number: number, input: OutletReceiptInput, actor = 'local-demo') =>
      moveStock(db, number, { input, actor, kind: 'dispatch' }, { day, clock }),
    complete: (number: number, output: number | BatchOutputInput, actor = 'local-demo', shortageReason?: string, inventoryRevision?: string) => {
      const input = typeof output === 'number' ? { quantity: output, shortageReason, inventoryRevision } : output
      return recordProduction(db, number, complete(input, { actor, clock }))
    },
    read: () => read(db, day),
    save: (input: BatchInput) => save(db, input, day),
  }
}
