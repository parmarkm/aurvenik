import { desc } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { batchLocations } from '../../shared/batches'
import { materialNeeds, type MaterialRecipe } from '../../shared/inventory'
import { materialByCode, materialCodeSchema, type MaterialItem } from '../../shared/materialCatalog'
import { MaterialError, materialKey } from '../../shared/materials'
import type { MaterialTrace, TraceBatch, TraceRecipe, TraceSale } from '../../shared/materialTrace'
import { plans } from './batchRows'
import { batchUsage, stockRow } from './closingStock'
import { readInventory } from './inventory'
import { identity } from './inventoryBalances'
import { readMaterialCatalog } from './materialCatalog'
import { readMenu } from './products'
import { recipeStore } from './recipes'
import { batchBalances } from './shortageRows'
import { availableBatch } from './stock'
import { tradingWindow } from './tradingDay'

type Row = typeof plans.$inferSelect
type Usage = Awaited<ReturnType<typeof batchUsage>>

function recipeAmount(recipe: MaterialRecipe, item: MaterialItem) {
  const matches = (line: { name: string }) => materialKey(line.name) === materialKey(item.name)
  return item.kind === 'ingredient'
    ? recipe.ingredients.find(matches)?.grams
    : recipe.packaging?.find(matches)?.units
}

async function linkedRecipes(tx: PgliteDatabase, item: MaterialItem): Promise<TraceRecipe[]> {
  const menu = await readMenu(tx)
  const products = new Map(menu.products.map(product => [product.id, product]))
  const recipes = await recipeStore(tx).list()
  return recipes.flatMap(recipe => {
    const quantity = recipeAmount(recipe, item)
    if (!quantity) return []
    const { productId, revision, yieldUnits } = recipe
    const product = products.get(productId)
    return [{ productId, name: product?.name ?? productId, active: product?.active ?? false, revision, quantity, yieldUnits }]
  })
}

async function postedUsage(tx: PgliteDatabase, key: string, now: Date) {
  const { movements } = await readInventory(tx, now)
  const posted = new Map<number, number>()
  const sales = new Map<string, TraceSale>()
  for (const line of movements) {
    if (line.type !== 'use' || identity(line) !== key) continue
    if (line.batch) posted.set(line.batch, (posted.get(line.batch) ?? 0) - line.quantity)
    if (!line.sale) continue
    const { productId, name, recipeRevision, quantity } = line.sale
    const group = JSON.stringify([productId, name, recipeRevision])
    const total = sales.get(group) ?? { productId, name, recipeRevision, sold: 0, used: 0 }
    total.sold += quantity
    total.used -= line.quantity
    sales.set(group, total)
  }
  return { posted, sales: [...sales.values()] }
}

function finishedStock(row: Row, usage: Usage, today: string) {
  const { snapshot, number } = row
  const sold = usage.sold.get(number) ?? 0
  const reserved = usage.reserved.get(number) ?? 0
  const { batch, ...stock } = stockRow(row, sold, reserved)
  const available = availableBatch(row, today, sold + reserved)
  return {
    ...stock, number: batch, availableOutlet: available.outlet, availableBakery: available.bakery,
    manufactured: snapshot.output?.manufactured, expiry: snapshot.output?.expiry,
    expired: Boolean(snapshot.output && available.expiry < today),
    dispatched: snapshot.dispatches?.reduce((sum, line) => sum + line.quantity, 0) ?? 0,
    received: batchLocations(snapshot).received,
  }
}

async function linkedBatches(tx: PgliteDatabase, item: MaterialItem, now: Date, posted: Map<number, number>): Promise<TraceBatch[]> {
  const rows = await tx.select().from(plans).orderBy(desc(plans.number))
  const linked = rows.filter(({ snapshot }) => !snapshot.purchase && recipeAmount(snapshot, item))
  if (!linked.length) return []
  const key = identity(item)
  const today = tradingWindow(now, '00:00').day
  const usage = await batchUsage(tx, new Set())
  return (await batchBalances(tx, linked)).map(row => {
    const { snapshot } = row
    const { recipeRevision, production, quantity: planned } = snapshot
    const plannedNeed = materialNeeds(snapshot, planned).find(need => identity(need) === key)?.quantity
    return {
      ...finishedStock(row, usage, today), recipeRevision, planned, plannedNeed, used: posted.get(row.number),
      stage: snapshot.output ? undefined : production?.stage,
      started: production ? production.startQuantity ?? planned : undefined,
    }
  })
}

export function materialTraceStore(db: PgliteDatabase, clock: () => Date) {
  return {
    read(code: string): Promise<MaterialTrace> {
      const parsed = materialCodeSchema.safeParse(code)
      if (!parsed.success) throw new MaterialError('Check the material code.', 400)
      return db.transaction(async tx => {
        const now = clock()
        const item = materialByCode(await readMaterialCatalog(tx), parsed.data)
        if (!item) throw new MaterialError('Choose a material from the catalogue.', 400)
        const { posted, sales } = await postedUsage(tx, identity(item), now)
        return {
          code: item.code, asOf: now.toISOString(),
          recipes: await linkedRecipes(tx, item),
          batches: await linkedBatches(tx, item, now, posted),
          ...(sales.length ? { sales } : {}),
        }
      })
    },
  }
}
