import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { AdviceInputs, ProductInput } from '../../../shared/advice/types'
import type { MenuProduct } from '../../../shared/products'
import type { readMaterialBook } from '../materialBook'
import { readInventory } from '../inventory'
import { readMaterialBills } from '../materialBillsRows'
import { readPlanningCalendar } from '../planningCalendar'
import { readMenu } from '../products'
import { readRecipes } from '../recipes'
import { tradingWindow } from '../tradingDay'
import { readHistory } from './history'
import { readSales } from './sales'
import { emptySupply, readSupply } from './supply'

function activeProducts(menu: MenuProduct[]) {
  return menu.flatMap<Pick<ProductInput, 'productId' | 'name' | 'mode'>>(({ id, name, stockMode, active }) => {
    if (!active || stockMode === 'purchased') return []
    return [{ productId: id, name, mode: stockMode ?? 'batch' }]
  })
}

export type Materials = Pick<Awaited<ReturnType<typeof readMaterialBook>>, 'view' | 'bills' | 'calendar'>

// The caller supplies one read transaction and one clock sample. No claims are
// made for ingredients or finished items by viewing advice.
export async function readAdviceInputs(tx: PgliteDatabase, now: Date, book?: Materials): Promise<AdviceInputs> {
  const today = tradingWindow(now, '00:00').day
  const asOf = now.toISOString()
  const menu = await readMenu(tx)
  const active = activeProducts(menu.products)
  const { supply, pendingNeeds } = await readSupply(tx, today, asOf)
  const { sales, firstTradingDay } = await readSales(tx, today)
  const history = await readHistory(tx, today, sales)
  const recipes = new Map((await readRecipes(tx)).map(r => [r.productId, r]))
  const products = active.map<ProductInput>(item => ({
    ...item, ...(supply.get(item.productId) ?? emptySupply()),
    ...history.get(item.productId),
    sales: sales.get(item.productId) ?? [], recipe: recipes.get(item.productId),
  }))
  const bills = book?.bills ?? await readMaterialBills(tx)
  const { balances } = book?.view ?? await readInventory(tx, now, bills)
  const { periods } = book?.calendar ?? await readPlanningCalendar(tx)
  return { today, asOf, firstTradingDay, menuRevision: menu.revision, products, periods, balances, pendingNeeds, bills }
}
