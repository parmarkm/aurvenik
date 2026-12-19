import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { productionForecast } from '../../../shared/advice/forecast'
import type { AdviceInputs, AdviceRow, ProductInput } from '../../../shared/advice/types'
import { materialNeeds } from '../../../shared/inventory'
import { identity } from '../inventoryBalances'
import { forecasts, type Opening } from './history'
import { readAdviceInputs, type Materials } from './inputs'

function opening(row: AdviceRow, event: boolean): Opening {
  const { mode, demand, recipeRevision, gap, canMake, quantity, findings, learning } = row
  const { bakery, outlet, reserved, inTransit, planned, inProgress } = row
  return {
    algorithm: 1, base: learning?.base ?? demand.expected, samples: learning?.samples ?? 0, event,
    mode, demand, recipeRevision, gap, canMake, quantity, findings,
    bakery, outlet, reserved, inTransit, planned, inProgress,
  }
}

// Use sellable inventory, never the simulated budget for other products.
function availability(input: AdviceInputs) {
  const balances = new Map(input.balances.map(line => [identity(line), line.available]))
  return (item: ProductInput) => {
    if (item.mode === 'batch') return item.outlet > 0
    if (!item.recipe) return undefined
    if (!item.recipe.yieldUnits) return false
    return materialNeeds(item.recipe, 1).every(need => (balances.get(identity(need)) ?? 0) >= need.quantity)
  }
}

function observations(input: AdviceInputs, rows: AdviceRow[]) {
  const stocked = availability(input)
  const items = new Map(input.products.map(item => [item.productId, item]))
  return rows.map(row => {
    const available = stocked(items.get(row.productId)!)
    return {
      day: input.today, productId: row.productId, capturedAt: input.asOf,
      opening: opening(row, !!row.festival), stocked: available === true,
      limited: row.demand.soldToday > 0 && available === false,
    }
  })
}

// The daily key is the operation identity. Only monotonic observations can change after first capture.
export async function captureForecast(tx: PgliteDatabase, now: Date, book?: Materials) {
  const input = await readAdviceInputs(tx, now, book)
  const rows = productionForecast(input)
  if (rows.length) {
    await tx.insert(forecasts).values(observations(input, rows)).onConflictDoUpdate({
      target: [forecasts.day, forecasts.productId],
      set: {
        stocked: sql`${forecasts.stocked} OR excluded.stocked`,
        limited: sql`${forecasts.limited} OR excluded.limited`,
      },
      setWhere: sql`(excluded.stocked AND NOT ${forecasts.stocked}) OR (excluded.limited AND NOT ${forecasts.limited})`,
    })
  }
  return { today: input.today, asOf: input.asOf, rows }
}
