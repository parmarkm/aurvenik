import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { forecast } from '../../shared/planning/forecast'
import { readMaterialBills } from './materialBills'
import { readMaterialCatalog } from './materialCatalog'
import { readMaterialSettlements } from './materialSettlements'
import { readPlanningCalendar } from './planningCalendar'
import { readDemand } from './planningDemand'
import { readProcurement } from './procurement'
import { readInventory } from './inventory'

// One snapshot for physical balances, expected deliveries and the recommendation.
export async function readMaterialBook(tx: PgliteDatabase, now: Date) {
  const items = await readMaterialCatalog(tx)
  const bills = await readMaterialBills(tx)
  const view = await readInventory(tx, now, bills)
  const settlements = await readMaterialSettlements(tx)
  const procurement = await readProcurement(tx)
  const calendar = await readPlanningCalendar(tx)
  const book = { items, bills, view, settlements, procurement, calendar }
  const demand = await readDemand(tx, items, view, now)
  return { ...book, forecast: forecast(book, demand) }
}

export function materialBook(db: PgliteDatabase, clock: () => Date) {
  return () => db.transaction(tx => readMaterialBook(tx, clock()))
}
