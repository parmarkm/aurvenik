import { createReport, intelligenceStore } from './intelligence'
import { createForecasts } from './advice/history'
import { captureForecast } from './advice/capture'
import { readAdviceInputs } from './advice/inputs'
import { prepareSaleMaterials } from './saleMaterials'
import { createMaterialSettlements, materialSettlementStore } from './materialSettlements'
import { createPlanningCalendar, planningCalendarStore } from './planningCalendar'
import { createProcurement, procurementStore } from './procurement'
import { materialBook } from './materialBook'
import { createMaterialCatalog, createMaterialProfiles, materialCatalogStore } from './materialCatalog'
import { createMaterialBills, materialBillsStore } from './materialBills'
import { materialIssueStore } from './materialIssues'
import { materialTraceStore } from './materialTrace'
import { cartStore, createCartActions } from './carts'
import { staleCart } from './cartChecks'
import { write } from './activity/context'
import { activityStore, installActivity } from './activity'
import { initializeMovements } from './movementLog'
import { purchaseStore } from './purchases'
import { initializeShortages } from './reportShortages'
import { shortageStore } from './shortages'
import { createInventory, inventoryStore } from './inventory'
import { dashboardStore } from './dashboard'
import { createBrands, tradingBrandStore } from './tradingBrand'
import { companyStore, createCompany } from './company'
import { createDirectory, directoryStore } from './staffDirectory'
import { createMaterials, materialsStore } from './materials'
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { desc, eq, sql } from 'drizzle-orm'
import { date, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { MenuError, type MenuData, type MenuProduct } from '../../shared/products'
import type { Checkout, OrderItem, Sale, SaleLine, SalesSummary } from '../../shared/contracts'
import { defaultSettings, receiptInfo } from '../../shared/settings'
import { closingStore, createClosing, createClosingRecords } from './closing'
import { createClosingHistory } from './closingHistory'
import type { tradingWindow } from './tradingDay'
import { initializeCutoffs, tradingSchedule } from './closingSettings'
import { batchStore, createBatches } from './batches'
import { settleStock, stockStore } from './stock'
import { createWaste, wasteStore } from './waste'
import { createStock } from './stockRows'
import { createHolds } from './holdRows'
import { completeHold, heldStore } from './holds'
import { createLogos, logoStore } from './logos'
import { createRecipes, recipeStore } from './recipes'
import { replenishmentStore } from './replenishment'
import { createMenu, menuStore, readMenu } from './products'
import { createSettings, readSettings, settingsStore } from './settings'

type Clock = () => Date
type Receipt = Omit<Sale, 'number' | 'operationId'>

const sales = pgTable('counter_sales', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  businessDay: date('business_day').notNull(),
  receipt: jsonb('receipt').$type<Receipt>().notNull(),
})

const createSales = sql`
  CREATE TABLE IF NOT EXISTS counter_sales (
    number serial PRIMARY KEY,
    operation_id text NOT NULL UNIQUE,
    fingerprint text NOT NULL,
    business_day date NOT NULL,
    receipt jsonb NOT NULL
  )
`

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

function fingerprint({ service, items, claimId, cartCommand }: Checkout): string {
  // A client may rebuild a cart in a different display order after reconnecting.
  const cart = items
    .map(({ productId, quantity }) => [productId, quantity] as const)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  // Preserve the fingerprint of earlier payments with no reservation.
  const payload = claimId === undefined ? [service, cart] : [service, cart, claimId]
  const target = cartCommand ? [...payload, { cartCommand }] : payload
  return createHash('sha256').update(JSON.stringify(target)).digest('hex')
}

function priceLine({ productId, quantity }: OrderItem, products: MenuProduct[]): SaleLine {
  const product = products.find(({ id }) => id === productId)
  if (!product) throw new MenuError('Unknown product in cart.', 400)
  if (!product.active) throw new MenuError('Remove archived items before checkout.', 412)
  return { productId, quantity, name: product.name, price: product.price }
}

function makeReceipt(input: Checkout, now: Date, menu: MenuData): Receipt {
  if ((input.menuRevision ?? 0) !== menu.revision) {
    throw new MenuError('The menu changed. Review the order and its new total before checkout.', 412)
  }
  const lines = input.items.map(item => priceLine(item, menu.products))
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  return { createdAt: now.toISOString(), service: input.service, lines, total }
}

function readSale({ number, operationId, receipt }: typeof sales.$inferSelect): Sale {
  return { number, operationId, ...receipt }
}

function replay(prior: typeof sales.$inferSelect, key: string): Sale {
  if (prior.fingerprint !== key) {
    throw Object.assign(new Error('This checkout ID was used for a different order.'), {
      statusCode: 409,
    })
  }
  return readSale(prior)
}

async function saleExists(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select({ number: sales.number }).from(sales).where(eq(sales.operationId, operationId))
  return Boolean(row)
}

async function insertSale(tx: Pick<PgliteDatabase, 'insert'>, sale: typeof sales.$inferInsert) {
  const [row] = await tx.insert(sales).values(sale).returning()
  if (!row) throw new Error('Missing receipt after checkout.')
  return readSale(row)
}

function checkout(db: PgliteDatabase, input: Checkout, clock: Clock, actor: string): Promise<Sale> {
  const { operationId } = input
  const key = fingerprint(input)
  // PGlite serializes transactions on its single connection. Replay the snapshot
  // before looking at today's prices, even when a product is no longer sold.
  return write(db, async (tx) => {
    const [prior] = await tx.select().from(sales).where(eq(sales.operationId, operationId))
    if (prior && input.cartCommand && prior.fingerprint !== key) throw staleCart()
    if (prior) return replay(prior, key)

    const now = clock()
    const claimedHold = await completeHold(tx, operationId, now, input.cartCommand ? undefined : input.claimId)
    const menu = await readMenu(tx)
    const receipt = makeReceipt(input, now, menu)
    const batches = await settleStock(tx, input, calendar.format(now), menu, actor, now, !!claimedHold)
    const recordUsage = await prepareSaleMaterials(tx, input, menu, actor, now, batches)
    const saved = await readSettings(tx)
    const snapshot = receiptInfo({ ...defaultSettings, ...saved })
    const sale = await insertSale(tx, {
      operationId,
      fingerprint: key,
      businessDay: calendar.format(now),
      receipt: { ...receipt, receiptInfo: snapshot, ...(batches?.length ? { batches } : {}) },
    })
    await recordUsage(sale.number)
    return sale
  })
}

async function readSales(db: Pick<PgliteDatabase, 'select'>, { day, start, end }: ReturnType<typeof tradingWindow>): Promise<SalesSummary> {
  const rows = await db.select().from(sales)
    .where(sql`(${sales.receipt}->>'createdAt') >= ${start} AND (${sales.receipt}->>'createdAt') < ${end}`)
    .orderBy(desc(sales.number))
  const total = rows.reduce((sum, { receipt }) => sum + receipt.total, 0)
  return { day, count: rows.length, total, sales: rows.map(readSale) }
}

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
  await db.execute(createCompany)
  await db.execute(createBrands)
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

export async function openStore(dataDir?: string, clock: Clock = () => new Date(), withCafeRecipe = false) {
  const client = new PGlite(dataDir)
  const db = drizzle(client)
  try {
    await initialize(db, withCafeRecipe)
    await installActivity(db, clock)
  } catch (error) {
    await client.close()
    throw error
  }

  return {
    activity: activityStore(db),
    company: { ...companyStore(db, clock), ...tradingBrandStore(db, clock) },
    directory: directoryStore(db, clock),
    dashboard: dashboardStore(db, clock, readSales),
    settings: settingsStore(db),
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
    close: () => client.close(),
  }
}
