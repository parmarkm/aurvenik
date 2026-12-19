import { asc, sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { batchLocations } from '../../../shared/batches'
import { materialNeeds, type MaterialNeed } from '../../../shared/inventory'
import { plans } from '../batchRows'
import { identity } from '../inventoryBalances'
import { batchUsage } from '../closingStock'
import { batchBalances } from '../shortageRows'
import { availableBatch } from '../stock'
import { dayWindow, shiftDay } from '../tradingDay'

type Row = typeof plans.$inferSelect
type Supply = ReturnType<typeof emptySupply>
type Usage = Awaited<ReturnType<typeof batchUsage>>

export function emptySupply() {
  const plannedNeeds: MaterialNeed[] = []
  return { bakery: 0, outlet: 0, inTransit: 0, reserved: 0, planned: 0, inProgress: 0, waste: 0, plannedNeeds }
}

function countFinished(supply: Supply, row: Row, usage: Usage, day: string) {
  const { number, snapshot } = row
  const stock = availableBatch(row, day, usage.sold.get(number) ?? 0)
  if (stock.expiry < day) return
  // Only claims backed by usable stock can cover demand. A missing reserved
  // item cannot also be offered to another customer.
  const reserved = Math.min(stock.outlet, usage.reserved.get(number) ?? 0)
  supply.reserved += reserved
  supply.outlet += stock.outlet - reserved
  supply.bakery += stock.bakery
  supply.inTransit += batchLocations(snapshot).transit
}

function totals(lines: MaterialNeed[]) {
  const needs = new Map<string, MaterialNeed>()
  for (const line of lines) {
    const key = identity(line)
    const prior = needs.get(key)
    if (prior) prior.quantity += line.quantity
    else needs.set(key, { ...line })
  }
  return [...needs.values()]
}

function countPlanned(supply: Supply, plan: Row['snapshot'], day: string) {
  if (plan.expiry < day || plan.manufactured > day) return
  const { production } = plan
  if (production) {
    const { start, end } = dayWindow(day, '00:00')
    if (production.expectedReadyAt >= start && production.expectedReadyAt < end) {
      supply.inProgress += production.startQuantity ?? plan.quantity
    }
  } else if (plan.manufactured === day && !plan.materialUse) {
    supply.planned += plan.quantity
    supply.plannedNeeds.push(...materialNeeds(plan, plan.quantity))
  }
}

function recentWaste({ waste }: Row['snapshot'], start: string, asOf: string) {
  return waste?.reduce((total, report) => {
    const recent = report.reportedAt >= start && report.reportedAt <= asOf
    return total + (report.status === 'approved' && recent ? report.quantity : 0)
  }, 0) ?? 0
}

async function relevantPlans(tx: PgliteDatabase, today: string, since: string) {
  // Expired output no longer covers demand but may still have been discarded this week.
  const { snapshot } = plans
  const rows = await tx.select().from(plans).where(sql`
    ${snapshot}->'purchase' IS NULL AND (
      coalesce(${snapshot}#>>'{output,expiry}', ${snapshot}->>'expiry') >= ${today}
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(${snapshot}->'waste') w WHERE w->>'reportedAt' >= ${since}
      )
    )
  `).orderBy(asc(plans.number))
  return batchBalances(tx, rows)
}

export async function readSupply(tx: PgliteDatabase, today: string, asOf: string) {
  const supply = new Map<string, Supply>()
  const since = dayWindow(shiftDay(today, -6), '00:00').start
  const rows = await relevantPlans(tx, today, since)
  const usage = await batchUsage(tx, new Set())
  for (const row of rows) {
    const { snapshot } = row
    const current = supply.get(snapshot.productId) ?? emptySupply()
    supply.set(snapshot.productId, current)
    current.waste += recentWaste(snapshot, since, asOf)
    if (snapshot.output) countFinished(current, row, usage, today)
    else countPlanned(current, snapshot, today)
  }
  // Archived products can still have a saved plan competing for the same flour.
  for (const item of supply.values()) item.plannedNeeds = totals(item.plannedNeeds)
  const pendingNeeds = totals([...supply.values()].flatMap(item => item.plannedNeeds))
  return { supply, pendingNeeds }
}
