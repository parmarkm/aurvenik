import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Checkout, OrderItem } from '../../shared/contracts'
import { materialNeeds, type InventoryMovement, type MaterialNeed } from '../../shared/inventory'
import type { MenuData } from '../../shared/products'
import { StockError, type BatchAllocation } from '../../shared/stock'
import { postUsage, readInventory, usageAllocator } from './inventory'
import { readMapping } from './workforce'
import { readRecipes } from './recipes'

type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>
type Writer = Reader & Pick<PgliteDatabase, 'insert'>
type Item = OrderItem & { name: string }

function madeToOrder(items: OrderItem[], menu: MenuData, batches: BatchAllocation[] = []): Item[] {
  const products = new Map(menu.products.map(product => [product.id, product]))
  // Legacy items may have lots even though their menu rule says made-to-order.
  const stocked = new Set(batches.map(line => line.productId))
  return items.flatMap(item => {
    const product = products.get(item.productId)
    if (!product?.active || product.stockMode !== 'made-to-order' || stocked.has(item.productId)) return []
    return [{ ...item, name: product.name }]
  })
}

async function requirements(tx: Reader, items: Item[]) {
  if (!items.length) return []
  const rows = await readRecipes(tx, items.map(item => item.productId))
  const recipes = new Map(rows.map(recipe => [recipe.productId, recipe]))
  return items.flatMap(item => {
    const recipe = recipes.get(item.productId)
    if (!recipe) return []
    if (!recipe.yieldUnits) throw new StockError('Set the recipe yield for ' + item.name + ' before taking payment.')
    const product = { ...item, recipeRevision: recipe.revision }
    return materialNeeds(recipe, item.quantity).map(need => ({ product, need }))
  })
}

function shortage(item: Item, need: MaterialNeed, missing: number, blocked: boolean) {
  const unit = need.kind === 'ingredient' ? ' g' : ' units'
  const detail = blocked ? ' Expired or held stock is unavailable.' : ''
  return new StockError('Insufficient ' + need.name + ' for ' + item.name + '. Short by ' + missing + unit + '.' + detail)
}

async function plan(tx: Reader, items: Item[], now: Date) {
  const needs = await requirements(tx, items)
  if (!needs.length) return []
  const outlet = (await readMapping(tx))?.outletId
  const view = await readInventory(tx, now, undefined, outlet ?? '')
  const allocate = usageAllocator(view)
  const local = new Set(view.lots?.filter(lot => lot.code).map(lot => lot.receiptId))
  return needs.map(({ product, need }) => {
    const { remaining, blocked, picks } = allocate(need)
    // An old negative shared balance must never consume a physical outlet lot.
    // The allocator deducts each eligible pick from its slots as we go.
    const protectedStock = picks.reduce((sum, pick) => sum + (local.has(pick.receiptId) ? pick.quantity : 0), 0)
    const missing = Math.round((need.quantity - protectedStock) * 1000) / 1000
    if (remaining < 0 && missing > 0) throw shortage(product, need, Math.min(-remaining, missing), blocked)
    return { product, need, picks }
  })
}

// Preflight does not reserve ingredients. Recheck the current stock and recipe at settlement.
export async function checkSaleMaterials(
  tx: Reader, items: OrderItem[], menu: MenuData, now: Date, batches?: BatchAllocation[],
) {
  await plan(tx, madeToOrder(items, menu, batches), now)
}

// Validate before allocating a receipt number. The caller posts these exact picks in
// the same transaction once the receipt exists, so a shortage cannot skip a number.
export async function prepareSaleMaterials(
  tx: Writer, order: Checkout, menu: MenuData, actor: string, now: Date, batches?: BatchAllocation[],
) {
  const items = madeToOrder(order.items, menu, batches)
  const lines = await plan(tx, items, now)
  return async (receipt: number) => {
    if (!lines.length) return
    const input = items.map(item => [item.productId, item.quantity] as const).sort(([a], [b]) => a.localeCompare(b, 'en'))
    const movements = lines.map(({ product, need, picks }): InventoryMovement => ({
      ...need, type: 'use', quantity: -need.quantity, actor, at: now.toISOString(),
      sale: { ...product, receipt }, ...(picks.length ? { picks } : {}),
    }))
    await postUsage(tx, 'sale:' + order.operationId, actor, [receipt, input], async () => movements)
  }
}
