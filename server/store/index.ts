import type { MemberDirectory, MemberLookup } from '../ports/members'
import { createRequests, memberServices } from './membership'
import type { DiscountSource, EntitlementSource } from '../ports/discounts'
import { counterTotalStore } from './billing/totals'
import { pickupStore } from './billing/pickups'
import { countOpenBookings } from './billing'
import { createPublicationLog, createPolicyHistory, preorderSettingsStore } from './preorders'
import { rejectOtherSandboxTender, sandboxUpiStore } from './upiSandbox'
import { createSandboxAttempts } from './upiSandbox/attempts'
import { createSandboxProvider } from './upiSandbox/provider'
import { demandDraftStore } from './demandDrafts'
import { createDemandDrafts, draftAllocations } from './demandDrafts/rows'
import { paymentSettingsStore } from './paymentSettings'
import { createPaymentSettings } from './paymentSettings/rows'
import { checkPaymentMode } from './paymentSettings/counter'
import { refundStore } from './refunds'
import { createRefunds, refundCollections, refundedReceipts } from './refunds/rows'
import { saleReturnStore } from './returns/index'
import { createSaleReturns, returnCollections, clearedCredits } from './returns/rows'
import { initializeOtpSettings, otpSettingsStore } from './otpSettings'
import { otpKeyDirectory, otpSecrets } from './otpSettings/secrets'
import { customerStore, initializeCustomers } from './customers'
import { advanceStore } from './billing/advances'
import { advanceCollections, createAdvances } from './billing/advanceRows'
import { billingStore, createBilling } from './billing'
import { creditedReceipts } from './billing/rows'
import { automaticBilling, checkCounterBilling } from './billing/automatic'
import { createPosBilling, posBillingStore } from './billing/pos'
import { createPayables, payablesStore } from './payables'
import { initializeStudio, studioStore } from './studio'
import { initializeMaterials, materialServices } from './materialServices'
import type { Services } from '../ports'
import { bindApproval, checkAccountLink } from './assignedAccess'
import { createWorkforce, workforceStore } from './workforce'
import { createTax, taxStore } from './tax'
import { booksStore } from './books'
import type { Checkout } from '../../shared/contracts'
import { checkout, readSales, saleExists, calendar } from './checkout'
import { createSales, orderReceipts, readClosingSales } from './saleRows'
import { cartStore, createCartActions } from './carts'
import { activityStore, installActivity } from './activity'
import { initializeMovements } from './movementLog'
import { purchaseStore } from './purchases'
import { initializeShortages } from './reportShortages'
import { shortageStore } from './shortages'
import { dashboardStore } from './dashboard'
import { initializeOrganization, companyServices } from './organization'
import { createDirectory, directoryStore } from './staffDirectory'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { closingStore, createClosing, createClosingRecords } from './closing'
import { createClosingHistory } from './closingHistory'
import { readinessService } from './readiness'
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

async function initializeAdministration(db: PgliteDatabase) {
  await db.execute(createSales)
  await db.execute(createRequests)
  await db.execute(createDirectory)
  await initializeOrganization(db)
  await initializeCustomers(db)
  await initializeOtpSettings(db)
  await db.execute(createTax)
  await db.execute(createPayables)
  await db.execute(createBilling)
  await db.execute(createAdvances)
  await db.execute(createRefunds)
  await db.execute(createSaleReturns)
  await db.execute(createPaymentSettings)
  await db.execute(createDemandDrafts)
  await db.execute(createPosBilling)
  await db.execute(createWorkforce)
  await db.execute(createPolicyHistory)
  await db.execute(createPublicationLog)
}

async function initialize(db: PgliteDatabase, withCafeRecipe: boolean) {
  await initializeAdministration(db)
  await initializeMaterials(db)
  await initializeStudio(db)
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

type Prepare = ReturnType<typeof memberServices>['prepareMember']

function administration(db: PgliteDatabase, clock: Clock, prepare: Prepare) {
  const books = booksStore(db, clock)
  const company = { ...companyServices(db, clock), ...books }
  return {
    activity: activityStore(db),
    company,
    books,
    tax: taxStore(db, clock),
    customers: customerStore(db, clock),
    billing: billingStore(db, clock, draftAllocations, clearedCredits),
    demandDrafts: demandDraftStore(db, clock),
    advances: advanceStore(db, clock, refundedReceipts),
    refunds: refundStore(db, clock),
    saleReturns: saleReturnStore(db, clock),
    paymentSettings: paymentSettingsStore(db, clock),
    preorderSettings: preorderSettingsStore(db, clock, true, countOpenBookings),
    pickups: pickupStore(db, clock),
    posBilling: {
      ...posBillingStore(db, clock),
      check: (input: Checkout, actor: string, session?: string) => checkCounterBilling(db, clock, input, actor,
        async (tx, query, user, now) => (await prepare(tx, query, user, now, session)).receipt),
    },
    payables: payablesStore(db, clock),
    workforce: workforceStore(db, clock),
    directory: directoryStore(db, clock, checkAccountLink),
    dashboard: dashboardStore(db, clock, readSales),
    settings: settingsStore(db),
  }
}

async function correctedKitchenOrders(tx: Pick<PgliteDatabase, 'select'>, orders: string[]) {
  const rows = await orderReceipts(tx, orders)
  const stopped = await creditedReceipts(tx, rows.map(row => row.number))
  return new Set(rows.filter(row => stopped.has(row.number)).map(row => row.orderId))
}

function counterServices(db: PgliteDatabase, clock: Clock, sandbox: boolean, prepare: Prepare) {
  const check: NonNullable<Parameters<typeof checkout>[5]> = async (tx, input, now) => {
    await checkPaymentMode(tx, input)
    if (sandbox) await rejectOtherSandboxTender(tx, input, now)
  }
  return {
    logos: logoStore(db),
    menu: menuStore(db),
    recipes: recipeStore(db, clock),
    studio: studioStore(db, clock),
    batches: batchStore(db, () => calendar.format(clock()), clock),
    holds: heldStore(db, clock, saleExists, date => calendar.format(date), correctedKitchenOrders),
    waste: wasteStore(db, clock),
    replenishments: replenishmentStore(db, calendar, clock),
    purchases: purchaseStore(db, clock),
    carts: cartStore(db, clock, date => calendar.format(date)),
    stock: stockStore(db, () => calendar.format(clock()), saleExists, clock),
    reviewSaleReadiness: readinessService(db, clock),
    checkout: (input: Checkout, actor = 'local-demo', session?: string) =>
      checkout(db, input, clock, actor, automaticBilling, check, (tx, order, user, now) => prepare(tx, order, user, now, session)),
    ...(sandbox && { sandboxUpi: sandboxUpiStore(db, clock) }),
    shortages: shortageStore(db, clock),
    closing: closingStore(db, clock, async (tx, window) =>
      readClosingSales(tx, window, await advanceCollections(tx, window), [
        ...await refundCollections(tx, window), ...await returnCollections(tx, window),
      ])),
    today: () => db.transaction(async tx => readSales(tx, (await tradingSchedule(tx, clock())).current)),
  }
}

export async function openStore(
  dataDir?: string, clock: Clock = () => new Date(), withCafeRecipe = false,
  secrets = otpSecrets(dataDir ? otpKeyDirectory() : undefined), sandbox = false, discounts?: DiscountSource,
  members?: MemberDirectory, entitlements?: EntitlementSource, remote?: MemberLookup,
) {
  const client = new PGlite(dataDir)
  const db = drizzle(client)
  try {
    await initialize(db, withCafeRecipe)
    if (sandbox) {
      await db.execute(createSandboxAttempts)
      await db.execute(createSandboxProvider)
    }
    await installActivity(db, clock)
    bindApproval(db)
  } catch (error) {
    await client.close()
    throw error
  }

  const { prepareMember, ...membership } = memberServices(db, clock, members, entitlements, discounts, remote)
  return {
    ...administration(db, clock, prepareMember),
    otpSettings: otpSettingsStore(db, secrets),
    ...materialServices(db, clock),
    ...counterServices(db, clock, sandbox, prepareMember),
    ...membership,
    reviewCounterTotal: counterTotalStore(db, clock, discounts),
    close: () => client.close(),
  } satisfies Services
}
