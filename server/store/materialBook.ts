import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { forecast } from '../../shared/planning/forecast'
import { readMaterialBills } from './materialBills'
import { readMaterialCatalog } from './materialCatalog'
import { managedBillIds, readMaterialSettlements } from './materialSettlements'
import { readPlanningCalendar } from './planningCalendar'
import { readDemand } from './planningDemand'
import { readProcurement } from './procurement'
import { readInventory } from './inventory'

// One snapshot for physical balances, expected deliveries and the recommendation.
export async function readMaterialBook(tx: PgliteDatabase, now: Date) {
  const items = await readMaterialCatalog(tx)
  const managed = await managedBillIds(tx)
  const bills = (await readMaterialBills(tx)).map(bill => managed.has(bill.operationId) ? { ...bill, managed: true as const } : bill)
  const view = await readInventory(tx, now, bills)
  const settlements = await readMaterialSettlements(tx)
  const procurement = await readProcurement(tx)
  const calendar = await readPlanningCalendar(tx)
  const book = { items, bills, view, settlements, procurement, calendar }
  // Planning observes all consumption. The actionable stock view stays confined
  // to the bakery and the shared legacy pool, as do counts and production.
  const combined = await readInventory(tx, now, bills, 'all')
  const demand = await readDemand(tx, items, combined, now)
  return { ...book, forecast: forecast({ ...book, view: combined }, demand) }
}

export function materialBook(db: PgliteDatabase, clock: () => Date) {
  return () => db.transaction(tx => readMaterialBook(tx, clock()))
}
