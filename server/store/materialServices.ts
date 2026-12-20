import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { createSupply } from './supplyRows'
import { supplyStore } from './supply'
import { createReport, intelligenceStore } from './intelligence'
import { createForecasts } from './advice/history'
import { captureForecast } from './advice/capture'
import { readAdviceInputs } from './advice/inputs'
import { createManagedBills, createMaterialSettlements, materialSettlementStore } from './materialSettlements'
import { createPlanningCalendar, planningCalendarStore } from './planningCalendar'
import { createProcurement, procurementStore } from './procurement'
import { materialBook } from './materialBook'
import { createMaterialCatalog, createMaterialProfiles, materialCatalogStore } from './materialCatalog'
import { createMaterialBills, materialBillsStore } from './materialBills'
import { materialIssueStore } from './materialIssues'
import { materialTraceStore } from './materialTrace'
import { createInventory, inventoryStore } from './inventory'
import { createMaterials, materialsStore } from './materials'

type Clock = () => Date

export async function initializeMaterials(db: PgliteDatabase) {
  await db.execute(createForecasts)
  await db.execute(createReport)
  await db.execute(createMaterials)
  await db.execute(createMaterialCatalog)
  await db.execute(createMaterialProfiles)
  await db.execute(createMaterialBills)
  await db.execute(createProcurement)
  await db.execute(createSupply)
  await db.execute(createPlanningCalendar)
  await db.execute(createMaterialSettlements)
  await db.execute(createManagedBills)
  await db.execute(createInventory)
}

export function materialServices(db: PgliteDatabase, clock: Clock) {
  return {
    inventory: inventoryStore(db, clock),
    materials: materialsStore(db, clock),
    materialCatalog: materialCatalogStore(db, clock),
    materialBook: materialBook(db, clock),
    intelligence: intelligenceStore(db, clock),
    captureForecast: () => db.transaction(tx => captureForecast(tx, clock())),
    productionAdvice: () => db.transaction(tx => readAdviceInputs(tx, clock())),
    supply: supplyStore(db, clock),
    procurement: procurementStore(db, clock),
    planningCalendar: planningCalendarStore(db, clock),
    materialSettlements: materialSettlementStore(db, clock),
    materialBills: materialBillsStore(db, clock),
    materialIssues: materialIssueStore(db, clock),
    materialTrace: materialTraceStore(db, clock),
  }
}
