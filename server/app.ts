import { registerPickups, registerPreorderSettings } from './preorders'
import { privateSession, registerCounterReviews } from './counterReviews'
import { validateReview } from './readiness'
import { registerSandboxUpi } from './upiSandbox'
import { registerDemandDrafts } from './demandDrafts'
import { registerPaymentSettings } from './paymentSettings'
import { registerSaleReturns } from './returns'
import { registerRefunds } from './refunds'
import { protectRequests, fail } from './http'
import { registerInsights } from './assistant/insights'
import { registerIntelligence } from './intelligence/service'
import { registerAdvice } from './advice'
import { registerCarts } from './carts'
import { registerOrganization } from './company'
import { registerActivity } from './activity'
import { registerPlanningCalendar } from './planningCalendar'
import { registerProcurement } from './procurement'
import { registerPurchases } from './purchases'
import { registerInventory } from './inventory'
import { registerDashboard } from './dashboard'
import { registerStudio } from './studio'
import { registerSupply } from './supply'
import { registerMaterialBook, registerMaterials } from './materials'
import { registerClosing } from './closing'
import Fastify, { type FastifyInstance } from 'fastify'
import { StockError, stockChangeSchema } from '../shared/stock'
import { registerCustomers } from './customers'
import type { InitialGateway } from './otpSettings'
import { checkoutReviewSchema, paymentSchema } from '../shared/contracts'
import { menuEditSchema } from '../shared/products'
import { registerWaste } from './waste'
import { registerReplenishment } from './replenishment'
import { registerBatches } from './batches'
import { registerRecipes } from './recipes'
import { registerHolds } from './holds'
import { registerPrompts } from './prompts'
import type { askAssistant } from './assistant'
import { createCredentials } from './assistant/credentials'
import { registerLogos } from './logos'
import { registerSettings } from './settings'
import { registerStaff, staffActor, type StaffOptions } from './staff'

import type { Installed as Store } from './ports'
import { registerAdvances, registerBilling, registerPosBilling } from './billing'
import { registerPayables } from './payables'
import { registerTax } from './tax'
import { registerBooks } from './books'
type Assistant = Parameters<typeof askAssistant>[2]

function registerStock(app: FastifyInstance, { stock }: Store) {
  if (!stock) return
  app.put('/api/stock/reservation', async request => {
    const input = stockChangeSchema.safeParse(request.body)
    if (!input.success) throw new StockError('Check the reservation and quantities.')
    return stock.reserve(input.data, staffActor(request))
  })
}

function registerCounter(app: FastifyInstance, store: Store, managed: boolean) {
  app.get('/api/menu', async () => {
    const menu = await store.menu.read()
    const stock = await store.stock?.read()
    return stock ? { ...menu, stock, ...(store.carts && { cartRecovery: true }) } : menu
  })
  app.put('/api/menu', async (request, reply) => {
    const input = menuEditSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    const menu = await store.menu.save(input.data)
    const stock = await store.stock?.read()
    return stock ? { ...menu, stock, ...(store.carts && { cartRecovery: true }) } : menu
  })
  app.get('/api/sales/today', async () => store.today())
  registerPayments(app, store)
  if (store.paymentSettings) registerPaymentSettings(app, store.paymentSettings)
  if (store.pickups) registerPickups(app, store.pickups)
  if (store.preorderSettings) registerPreorderSettings(app, store.preorderSettings)
  if (store.sandboxUpi) registerSandboxUpi(app, store.sandboxUpi)
  if (store.advances) registerAdvances(app, store.advances)
  if (managed && store.saleReturns) registerSaleReturns(app, store.saleReturns)
  if (store.refunds) registerRefunds(app, store.refunds, store.preorderSettings)
}

function registerPayments(app: FastifyInstance, store: Store) {
  registerCounterReviews(app, store)
  app.post('/api/checkout/validate', async (request, reply) => {
    const input = checkoutReviewSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    if (input.data.tender) await store.paymentSettings?.check(input.data)
    if (input.data.member) {
      const session = privateSession(request)
      if (!session || !store.posBilling || request.url.includes('?')) return fail(reply, 403)
      await store.posBilling.check(input.data, staffActor(request), session)
    } else await store.posBilling?.check(input.data, staffActor(request))
    await validateReview(store, input.data, staffActor(request))
    return { ok: true }
  })
  app.post('/api/checkout', async (request, reply) => {
    const input = paymentSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    if (input.data.customer && !store.customers) return fail(reply, 400)
    if (input.data.member) {
      const session = privateSession(request)
      if (!session || !store.reviewMemberDiscount || request.url.includes('?')) return fail(reply, 403)
      return store.checkout(input.data, staffActor(request), session)
    }
    return store.checkout(input.data, staffActor(request))
  })
}

function registerProduction(app: FastifyInstance, store: Store) {
  registerRecipes(app, store.recipes)
  if (store.studio) registerStudio(app, store.studio)
  registerBatches(app, store.batches)
  if (store.purchases) registerPurchases(app, store.purchases)
  if (store.waste) registerWaste(app, store.waste)
  if (store.replenishments) registerReplenishment(app, store.replenishments)
  if (store.inventory) registerInventory(app, store.inventory)
  if (store.planningCalendar) registerPlanningCalendar(app, store.planningCalendar)
  if (store.procurement) registerProcurement(app, store.procurement)
  if (store.materials) registerMaterials(app, store.materials)
  if (store.supply) registerSupply(app, store.supply)
  registerMaterialBook(app, store)
}

function installOrganization(
  app: FastifyInstance, store: Pick<Store, 'company' | 'books' | 'tax' | 'payables' | 'billing' | 'posBilling' | 'demandDrafts'>, directory: ReturnType<typeof registerStaff>,
) {
  if (store.company) registerOrganization(app, store.company, directory)
  if (store.billing) registerBilling(app, store.billing)
  if (store.posBilling) registerPosBilling(app, store.posBilling)
  if (store.payables) registerPayables(app, store.payables)
  if (store.demandDrafts) registerDemandDrafts(app, store.demandDrafts)
  if (store.tax) registerTax(app, store.tax)
  if (store.books) registerBooks(app, store.books)
  else if (store.company?.books && store.company.saveBook) {
    registerBooks(app, {
      books: store.company.books.bind(store.company),
      saveBook: store.company.saveBook.bind(store.company),
    })
  }
}

export function buildApp(
  store: Store, assistant?: Assistant, keys = createCredentials(), staff?: StaffOptions, secure = false,
  app: FastifyInstance = Fastify({ bodyLimit: 16 * 1024 }), otp?: InitialGateway,
) {
  protectRequests(app)
  const directory = registerStaff(app, staff, store.directory, secure, store.workforce, store.preorderSettings)
  installOrganization(app, store, directory)
  if (store.customers) registerCustomers(app, store.customers, otp, store.otpSettings)
  if (store.activity) registerActivity(app, store.activity)
  if (store.dashboard) registerDashboard(app, store.dashboard)
  if (store.logos) registerLogos(app, store.logos)
  const currentAI = registerSettings(app, store.settings, keys, assistant, store.logos)
  if (store.intelligence) registerIntelligence(app, store.intelligence)
  if (store.productionAdvice) registerAdvice(app, store.productionAdvice, currentAI, keys)
  app.get('/api/status', async () => ({ assistant: (await currentAI()).enabled }))
  if (store.carts) registerCarts(app, store.carts)
  registerStock(app, store)
  registerCounter(app, store, !!directory.managed && !!store.workforce)
  registerHolds(app, store.holds)
  registerProduction(app, store)
  if (store.closing) registerClosing(app, store.closing, directory, store.shortages)
  registerPrompts(app, store, currentAI, keys)
  registerInsights(app, store, currentAI, keys, directory)
  return app
}
