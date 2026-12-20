import { productSales } from '../saleRows'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { SalesDay } from '../../../shared/advice/demand'

type PaidUnits = SalesDay & { productId: string }

function byProduct(rows: PaidUnits[]) {
  const history = new Map<string, SalesDay[]>()
  for (const { productId, day, quantity } of rows) {
    const sales = history.get(productId) ?? []
    sales.push({ day, quantity })
    history.set(productId, sales)
  }
  return history
}

// Checkout persists business_day as the IST calendar date. Only settled, aggregated
// line quantities cross this boundary, including sales before a recipe was added.
export async function readSales(tx: PgliteDatabase, today: string) {
  const { firstTradingDay, rows } = await productSales(tx, today)
  return { firstTradingDay, sales: byProduct(rows) }
}
