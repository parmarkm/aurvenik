import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Checkout, OrderItem } from '../../shared/contracts'
import { materialNeeds, type InventoryMovement, type MaterialNeed } from '../../shared/inventory'
import type { MenuData } from '../../shared/products'
import { StockError, type BatchAllocation } from '../../shared/stock'
import { postUsage, readInventory, usageAllocator } from './inventory'
import { readMapping } from './workforce'
import { materialKey } from '../../shared/materials'
import type { SaleIssue } from '../../shared/readiness'
import { readRecipes, readSaleRequirements } from './recipes'

type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>
type SaleReader = Reader & Partial<Pick<PgliteDatabase, 'execute'>>
type Writer = SaleReader & Pick<PgliteDatabase, 'insert'>
type Item = OrderItem & { name: string }

function madeToOrder(items: OrderItem[], menu: MenuData, batches: BatchAllocation[] = []): Item[] {
  const products = new Map(menu.products.map(product => [product.id, product]))
  // Legacy items may have lots even though their menu rule says made-to-order.
  const stocked = new Map<string, number>()
  for (const pick of batches) stocked.set(pick.productId, (stocked.get(pick.productId) ?? 0) + pick.quantity)
  return items.flatMap(item => {
    const product = products.get(item.productId)
    if (!product?.active || product.stockMode !== 'made-to-order') return []
    if (stocked.has(item.productId)) {
      if (stocked.get(item.productId) !== item.quantity) throw new StockError('Check the reserved batch quantity.')
      return []
    }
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

type Demand = { product: Omit<NonNullable<InventoryMovement['sale']>, 'receipt'>; need: MaterialNeed }

function affected(issues: SaleIssue[], needs: Demand[], need: MaterialNeed) {
  for (const row of needs) {
    const id = row.product.productId
    if (row.need.kind !== need.kind || materialKey(row.need.name) !== materialKey(need.name)) continue
    if (!issues.some(i => i.productId === id)) issues.push({ productId: id, reason: 'SHORTAGE',
      message: row.product.name + ' · Insufficient stock. Check with the stock team or adjust the quantity.' })
  }
}

async function plan(tx: Reader, needs: Demand[], now: Date, issues?: SaleIssue[]) {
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
    if (remaining < 0 && missing > 0) {
      if (!issues) throw shortage(product, need, Math.min(-remaining, missing), blocked)
      affected(issues, needs, need)
    }
    return { product, need, picks }
  })
}

// Preflight does not reserve ingredients. Recheck the current stock and recipe at settlement.
export async function checkSaleMaterials(
  tx: Reader, items: OrderItem[], menu: MenuData, now: Date, batches?: BatchAllocation[],
) {
  await plan(tx, await requirements(tx, madeToOrder(items, menu, batches)), now)
}

const guidance = {
  NO_RECIPE: 'Recipe missing. Ask the recipe team to link it, or remove the item.',
  INVALID_YIELD: 'Set the recipe yield in Recipes before payment.',
  REVIEW_REQUIRED: 'Owner review required for this version.',
  PACKAGING_UNRESOLVED: 'Ask the Owner to review packaging.',
  MATERIAL_UNMAPPED: 'Ask the recipe team to check material identities.',
}

export async function reviewMaterials(
  tx: SaleReader, order: OrderItem[], menu: MenuData, now: Date, batches?: BatchAllocation[],
) {
  const items = madeToOrder(order, menu, batches)
  const needs: Demand[] = []
  const issues: SaleIssue[] = []
  const outletId = items.length ? (await readMapping(tx))?.outletId ?? null : null
  const decisions = []
  for (const { productId, quantity, name } of items) {
    const source = menu.products.find(p => p.id === productId)!
    if (!tx.execute) throw new StockError('Sale readiness unavailable. Check again.')
    const result = await readSaleRequirements(tx as Required<SaleReader>, source)
    if (typeof result === 'string') {
      issues.push({ productId, reason: result, message: name + ' · ' + guidance[result] })
      continue
    }
    const { recipe, decision } = result
    const product = { productId, quantity, name, recipeRevision: recipe.revision, clearance: { ...decision, outletId } }
    decisions.push(product)
    for (const need of materialNeeds(recipe, quantity)) needs.push({ product, need })
  }
  const lines = await plan(tx, needs, now, issues)
  return { items, lines, issues, decisions: decisions.sort((a, b) => a.productId.localeCompare(b.productId, 'en')) }
}

export function requireMaterials(result: Awaited<ReturnType<typeof reviewMaterials>>) {
  if (result.issues.length) throw new StockError(result.issues.map(i => i.message).join(' '))
  return result.decisions
}

// Validate before allocating a receipt number. The caller posts these exact picks in
// the same transaction once the receipt exists, so a shortage cannot skip a number.
export async function prepareSaleMaterials(
  tx: Writer, order: Checkout, menu: MenuData, actor: string, now: Date, batches?: BatchAllocation[],
) {
  const result = await reviewMaterials(tx, order.items, menu, now, batches)
  requireMaterials(result)
  const { items, lines } = result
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
