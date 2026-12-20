import type { Services } from '../ports'
import { bindApproval, checkAccountLink } from './assignedAccess'
import { createWorkforce, workforceStore } from './workforce'
import { createTax, taxStore } from './tax'
import { booksStore } from './books'
import type { Checkout } from '../../shared/contracts'
import { checkout, readSales, saleExists, calendar } from './checkout'
import { createSales } from './saleRows'
import { createReport, intelligenceStore } from './intelligence'
import { createForecasts } from './advice/history'
import { captureForecast } from './advice/capture'
import { readAdviceInputs } from './advice/inputs'
import { createMaterialSettlements, materialSettlementStore } from './materialSettlements'
import { createPlanningCalendar, planningCalendarStore } from './planningCalendar'
import { createProcurement, procurementStore } from './procurement'
import { materialBook } from './materialBook'
import { createMaterialCatalog, createMaterialProfiles, materialCatalogStore } from './materialCatalog'
import { createMaterialBills, materialBillsStore } from './materialBills'
import { materialIssueStore } from './materialIssues'
import { materialTraceStore } from './materialTrace'
import { cartStore, createCartActions } from './carts'
import { activityStore, installActivity } from './activity'
import { initializeMovements } from './movementLog'
import { purchaseStore } from './purchases'
import { initializeShortages } from './reportShortages'
import { shortageStore } from './shortages'
import { createInventory, inventoryStore } from './inventory'
import { dashboardStore } from './dashboard'
import { initializeOrganization, companyServices } from './organization'
import { createDirectory, directoryStore } from './staffDirectory'
import { createMaterials, materialsStore } from './materials'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { closingStore, createClosing, createClosingRecords } from './closing'
import { createClosingHistory } from './closingHistory'
import { initializeCutoffs, tradingSchedule } from './closingSettings'
import { batchStore, createBatches } from './batches'
import { stockStore } from './stock'
import { createWaste, wasteStore } from './waste'
import { createStock } from './stockRows'
import { createHolds } from './holdRows'
import { heldStore } from './holds'
import { createLogos, logoStore } from './logos'
import { createRecipes, recipeStore } from './recipes'
import { replenishmentStore } from './replenishment'
import { createMenu, menuStore } from './products'
import { createSettings, settingsStore } from './settings'

type Clock = () => Date

async function initializeMaterials(db: PgliteDatabase) {
  await db.execute(createMaterials)
  await db.execute(createMaterialCatalog)
  await db.execute(createMaterialProfiles)
  await db.execute(createMaterialBills)
  await db.execute(createProcurement)
  await db.execute(createPlanningCalendar)
  await db.execute(createMaterialSettlements)
  await db.execute(createInventory)
}

async function initialize(db: PgliteDatabase, withCafeRecipe: boolean) {
  await db.execute(createSales)
  await db.execute(createForecasts)
  await db.execute(createReport)
  await db.execute(createDirectory)
  await initializeOrganization(db)
  await db.execute(createTax)
  await db.execute(createWorkforce)
  await initializeMaterials(db)
  await db.execute(createClosing)
  await db.execute(createClosingRecords)
  await db.execute(createClosingHistory)
  await initializeCutoffs(db)
  await db.execute(createSettings)
  await createMenu(db)
  await createHolds(db)
  await createRecipes(db, withCafeRecipe)
  await db.execute(createBatches)
  await initializeMovements(db)
  await db.execute(createStock)
  await db.execute(createCartActions)
  await initializeShortages(db)
  await db.execute(createWaste)
  await db.execute(createLogos)
}

function administration(db: PgliteDatabase, clock: Clock) {
  const books = booksStore(db, clock)
  const company = { ...companyServices(db, clock), ...books }
  return {
    activity: activityStore(db),
    company,
    books,
    tax: taxStore(db, clock),
    workforce: workforceStore(db, clock),
    directory: directoryStore(db, clock, checkAccountLink),
    dashboard: dashboardStore(db, clock, readSales),
    settings: settingsStore(db),
  }
}

function materialServices(db: PgliteDatabase, clock: Clock) {
  return {
    inventory: inventoryStore(db, clock),
    materials: materialsStore(db, clock),
    materialCatalog: materialCatalogStore(db, clock),
    materialBook: materialBook(db, clock),
    intelligence: intelligenceStore(db, clock),
    captureForecast: () => db.transaction(tx => captureForecast(tx, clock())),
    productionAdvice: () => db.transaction(tx => readAdviceInputs(tx, clock())),
    procurement: procurementStore(db, clock),
    planningCalendar: planningCalendarStore(db, clock),
    materialSettlements: materialSettlementStore(db, clock),
    materialBills: materialBillsStore(db, clock),
    materialIssues: materialIssueStore(db, clock),
    materialTrace: materialTraceStore(db, clock),
  }
}

function counterServices(db: PgliteDatabase, clock: Clock) {
  return {
    logos: logoStore(db),
    menu: menuStore(db),
    recipes: recipeStore(db),
    batches: batchStore(db, () => calendar.format(clock()), clock),
    holds: heldStore(db, clock, saleExists, date => calendar.format(date)),
    waste: wasteStore(db, clock),
    replenishments: replenishmentStore(db, calendar, clock),
    purchases: purchaseStore(db, clock),
    carts: cartStore(db, clock, date => calendar.format(date)),
    stock: stockStore(db, () => calendar.format(clock()), saleExists, clock),
    checkout: (input: Checkout, actor = 'local-demo') => checkout(db, input, clock, actor),
    shortages: shortageStore(db, clock),
    closing: closingStore(db, clock, readSales),
    today: () => db.transaction(async tx => readSales(tx, (await tradingSchedule(tx, clock())).current)),
  }
}

export async function openStore(dataDir?: string, clock: Clock = () => new Date(), withCafeRecipe = false) {
  const client = new PGlite(dataDir)
  const db = drizzle(client)
  try {
    await initialize(db, withCafeRecipe)
    await installActivity(db, clock)
    bindApproval(db)
  } catch (error) {
    await client.close()
    throw error
  }

  return {
    ...administration(db, clock),
    ...materialServices(db, clock),
    ...counterServices(db, clock),
    close: () => client.close(),
  } satisfies Services
}
