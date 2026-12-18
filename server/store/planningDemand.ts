import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { materialNeeds, type InventoryView } from '../../shared/inventory'
import type { MaterialItem } from '../../shared/materialCatalog'
import type { DailyDemand, PlanningDemand } from '../../shared/planning/demand'
import { plans } from './batchRows'
import { identity } from './inventoryBalances'
import { readMenu } from './products'
import { readRecipes } from './recipes'
import { tradingWindow } from './tradingDay'

type Codes = Map<string, string>
type BatchUse = Map<number, { code: string; used: number }[]>
type SoldBatch = { day: string; batch: number; sold: number; made: number }

function dailyTotals() {
  const totals = new Map<string, DailyDemand>()
  function add(code: string, day: string, quantity: number) {
    const key = day + ':' + code
    const row = totals.get(key) ?? { code, day, quantity: 0 }
    row.quantity += quantity
    totals.set(key, row)
  }
  const rows = () => [...totals.values()].sort((a, b) => a.day.localeCompare(b.day) || a.code.localeCompare(b.code))
  return { rows, add }
}

async function activeMaterials(tx: PgliteDatabase, codes: Codes) {
  const { products } = await readMenu(tx)
  const active = new Set(products.filter(p => p.active && p.stockMode !== 'purchased').map(p => p.id))
  const linked = new Set<string>()
  for (const recipe of await readRecipes(tx)) {
    if (!active.has(recipe.productId)) continue
    // Even a recipe without a yield can identify a stock risk. Do not infer quantities from it.
    for (const { name } of recipe.ingredients) {
      const code = codes.get(identity({ kind: 'ingredient', name }))
      if (code) linked.add(code)
    }
    for (const { name } of recipe.packaging ?? []) {
      const code = codes.get(identity({ kind: 'packaging', name }))
      if (code) linked.add(code)
    }
  }
  return [...linked].sort()
}

async function plannedNeeds(tx: PgliteDatabase, codes: Codes, today: string) {
  const pending = await tx.select({ recipe: plans.snapshot }).from(plans).where(sql`
    ${plans.snapshot}->'production' IS NULL AND ${plans.snapshot}->'output' IS NULL
    AND ${plans.snapshot}->'purchase' IS NULL AND ${plans.snapshot}->'materialUse' IS NULL
    AND ${plans.snapshot}->>'expiry' >= ${today}
  `)
  const due = dailyTotals()
  for (const { recipe } of pending) {
    const day = recipe.manufactured < today ? today : recipe.manufactured
    for (const need of materialNeeds(recipe, recipe.quantity)) {
      const code = codes.get(identity(need))
      if (code) due.add(code, day, need.quantity)
    }
  }
  return due.rows()
}

async function soldBatches(tx: PgliteDatabase, today: string) {
  // Checkout saves the IST calendar day independently of any night-close cutoff.
  // Limit this read to quantities. No receipt details or commercial totals leave the database.
  const { rows } = await tx.execute<SoldBatch>(sql`
    SELECT business_day::text AS day, plan.number AS batch, sum((part->>'quantity')::int)::int AS sold,
      (plan.snapshot#>>'{output,quantity}')::int AS made
    FROM counter_sales sale
      CROSS JOIN LATERAL jsonb_array_elements(sale.receipt->'batches') part
      JOIN counter_batch_plans plan ON plan.number = (part->>'batch')::int
    WHERE sale.business_day <= ${today}::date AND plan.snapshot->'purchase' IS NULL
    GROUP BY business_day, plan.number ORDER BY business_day, plan.number
  `)
  return rows
}

async function salesDemand(tx: PgliteDatabase, codes: Codes, view: InventoryView, today: string) {
  const sales = dailyTotals()
  const batches: BatchUse = new Map()
  for (const movement of view.movements) {
    if (movement.type !== 'use' || movement.quantity >= 0) continue
    const code = codes.get(identity(movement))
    if (!code) continue
    if (movement.sale) {
      const { day } = tradingWindow(new Date(movement.at), '00:00')
      if (day <= today) sales.add(code, day, -movement.quantity)
    } else if (movement.batch) {
      const lines = batches.get(movement.batch) ?? []
      lines.push({ code, used: -movement.quantity })
      batches.set(movement.batch, lines)
    }
  }
  if (!batches.size) return sales.rows()
  for (const { batch, made, sold, day } of await soldBatches(tx, today)) {
    if (made <= 0) continue
    for (const { code, used } of batches.get(batch) ?? []) sales.add(code, day, used * sold / made)
  }
  return sales.rows()
}

export async function readDemand(tx: PgliteDatabase, items: MaterialItem[], view: InventoryView, now: Date): Promise<PlanningDemand> {
  const { day: today } = tradingWindow(now, '00:00')
  const codes = new Map(items.map(item => [identity(item), item.code]))
  const linkedCodes = await activeMaterials(tx, codes)
  const plans = await plannedNeeds(tx, codes, today)
  const sales = await salesDemand(tx, codes, view, today)
  return { today, sales, plans, linkedCodes }
}
