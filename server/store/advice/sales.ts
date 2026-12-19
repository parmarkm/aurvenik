import { sql } from 'drizzle-orm'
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
  const first = await tx.execute<{ day: string | null }>(sql`
    SELECT min(business_day)::text AS day FROM counter_sales WHERE business_day <= ${today}::date
  `)
  const daily = await tx.execute<PaidUnits>(sql`
    SELECT business_day::text AS day, item->>'productId' AS "productId",
      sum((item->>'quantity')::int)::int AS quantity
    FROM counter_sales sale
      CROSS JOIN LATERAL jsonb_array_elements(sale.receipt->'lines') item
    WHERE business_day BETWEEN ${today}::date - INTERVAL '2 years' AND ${today}::date
    GROUP BY business_day, item->>'productId' ORDER BY business_day, "productId"
  `)
  return { firstTradingDay: first.rows[0]?.day ?? undefined, sales: byProduct(daily.rows) }
}
