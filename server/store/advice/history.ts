import { and, gte, lte, sql } from 'drizzle-orm'
import { boolean, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { AdviceRow } from '../../../shared/advice/types'
import type { ForecastDay } from '../../../shared/advice/learning'
import type { SalesDay } from '../../../shared/advice/demand'
import { shiftDay } from '../tradingDay'
import { readOutcomes } from './outcomes'

export type Opening = Pick<AdviceRow, 'mode' | 'demand' | 'recipeRevision' | 'gap' | 'canMake' | 'quantity' |
  'bakery' | 'outlet' | 'reserved' | 'inTransit' | 'planned' | 'inProgress' | 'findings'> & {
    algorithm: 1; base: number; samples: number; event: boolean
  }

const forecasts = pgTable('production_forecasts', {
  day: text().notNull(),
  productId: text('product_id').notNull(),
  capturedAt: text('captured_at').notNull(),
  opening: jsonb().$type<Opening>().notNull(),
  stocked: boolean().notNull(),
  limited: boolean().notNull(),
}, t => [primaryKey({ columns: [t.day, t.productId] })])

export const createForecasts = sql`
  CREATE TABLE IF NOT EXISTS production_forecasts (
    day text NOT NULL, product_id text NOT NULL, captured_at text NOT NULL,
    opening jsonb NOT NULL, stocked boolean NOT NULL, limited boolean NOT NULL,
    PRIMARY KEY (day, product_id)
  )
`

type Saved = typeof forecasts.$inferSelect
type History = { history: ForecastDay[]; capturedAt?: string; openingForecast?: number }
type Sales = Map<string, SalesDay[]>
type Outcomes = Awaited<ReturnType<typeof readOutcomes>>

function observation(saved: Saved, sold: number, trading: boolean, results: Outcomes): ForecastDay {
  const { day, capturedAt, opening, productId, limited, stocked } = saved
  const { base, demand, event, canMake } = opening
  const output = results.get(productId)?.get(day) ?? { planned: 0, produced: 0, waste: 0 }
  return {
    day, capturedAt, base, forecast: demand.expected, suggested: canMake, ...output, sold, trading, event,
    late: demand.soldToday > 0, constrained: limited || (!stocked && !sold),
  }
}

function salesIndex(sales: Sales, start: string) {
  const trading = new Set<string>()
  const units = new Map<string, Map<string, number>>()
  for (const [productId, history] of sales) {
    const daily = new Map<string, number>()
    for (const { day, quantity } of history) {
      if (day < start || !quantity) continue
      trading.add(day)
      daily.set(day, quantity)
    }
    units.set(productId, daily)
  }
  return { trading, units }
}

export async function readHistory(tx: PgliteDatabase, today: string, sales: Sales) {
  const start = shiftDay(today, -28)
  const records = await tx.select().from(forecasts).where(and(gte(forecasts.day, start), lte(forecasts.day, today)))
  const byProduct = new Map<string, History>()
  if (!records.length) return byProduct
  const results = records.some(r => r.day < today) ? await readOutcomes(tx, today) : new Map()
  const { trading, units } = salesIndex(sales, start)
  for (const record of records) {
    const { day, productId } = record
    const item: History = byProduct.get(productId) ?? { history: [] }
    if (day === today) {
      item.capturedAt = record.capturedAt
      item.openingForecast = record.opening.demand.expected
    } else {
      const sold = units.get(productId)?.get(day) ?? 0
      item.history.push(observation(record, sold, trading.has(day), results))
    }
    byProduct.set(productId, item)
  }
  return byProduct
}

export async function saveForecasts(tx: Pick<PgliteDatabase, 'insert'>, rows: Saved[]) {
  if (rows.length) {
    await tx.insert(forecasts).values(rows).onConflictDoUpdate({
      target: [forecasts.day, forecasts.productId],
      set: {
        stocked: sql`${forecasts.stocked} OR excluded.stocked`,
        limited: sql`${forecasts.limited} OR excluded.limited`,
      },
      setWhere: sql`(excluded.stocked AND NOT ${forecasts.stocked}) OR (excluded.limited AND NOT ${forecasts.limited})`,
    })
  }
}
