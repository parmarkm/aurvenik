import { registerInsights } from './assistant/insights'
import { registerIntelligence } from './intelligence/service'
import { registerAdvice } from './advice'
import { CartError } from '../shared/carts'
import { registerCarts } from './carts'
import { registerOrganization } from './company'
import { CompanyError } from '../shared/company'
import { registerActivity } from './activity'
import { registerPlanningCalendar } from './planningCalendar'
import { registerProcurement } from './procurement'
import { registerPurchases } from './purchases'
import { registerInventory } from './inventory'
import { registerDashboard } from './dashboard'
import { DirectoryError } from '../shared/directory'
import { MaterialError } from '../shared/materials'
import { registerMaterialBook, registerMaterials } from './materials'
import { ClosingError } from '../shared/closing'
import { registerClosing } from './closing'
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify'
import { StockError, stockChangeSchema } from '../shared/stock'
import { checkoutSchema } from '../shared/contracts'
import { BasketError } from '../shared/basket'
import { MenuError, menuEditSchema } from '../shared/products'
import { HoldError } from '../shared/holds'
import { BatchError } from '../shared/batches'
import { registerWaste } from './waste'
import { registerReplenishment } from './replenishment'
import { registerBatches } from './batches'
import { RecipeError } from '../shared/recipes'
import { registerRecipes } from './recipes'
import { registerHolds } from './holds'
import { registerPrompts } from './prompts'
import { askAssistant, ReceiptLookupError } from './assistant'
import { createCredentials } from './assistant/credentials'
import { ApiFailure } from './assistant/transport'
import { registerLogos } from './logos'
import { registerSettings } from './settings'
import { registerStaff, staffActor, type StaffOptions } from './staff'

import type { Installed as Store } from './ports'
import { registerBooks } from './books'
type Assistant = Parameters<typeof askAssistant>[2]

const messages = new Map([
  [400, 'Check the request and try again.'],
  [403, 'Open the counter directly to use this service.'],
  [404, 'Page or operation not found.'],
  [409, 'This checkout ID belongs to a different order. Review today’s sales.'],
  [413, 'The request is too large.'],
  [415, 'Send a JSON request.'],
  [422, 'Ask for today’s sales, a receipt or an invoice, or request one order, menu, recipe, batch or branding change.'],
  [503, 'The local assistant is unavailable. Open Sales to see today’s total.'],
])

function fail(reply: FastifyReply, code: number) {
  const message = messages.get(code)
  if (message) return reply.code(code).send({ message })
  return reply.code(500).send({ message: 'Could not confirm the result. Try again.' })
}

function protectRequests(app: FastifyInstance) {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    if (!request.url.startsWith('/api/') && !request.url.startsWith('/staff/')) return
    reply.header('Cache-Control', 'no-store')
    if (request.headers['sec-fetch-site'] === 'cross-site') return fail(reply, 403)
  })
  app.setNotFoundHandler((_request, reply) => fail(reply, 404))
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof DirectoryError || error instanceof CartError || error instanceof CompanyError) return reply.code(error.statusCode).send({ message: error.message })
    if (error instanceof StockError) return reply.code(422).send({ message: error.message })
    if (error instanceof MenuError || error instanceof HoldError) return reply.code(error.statusCode).send({ message: error.message })
    if (error instanceof RecipeError || error instanceof BatchError || error instanceof ClosingError || error instanceof MaterialError) return reply.code(error.statusCode).send({ message: error.message })
    if (error instanceof ReceiptLookupError) return reply.code(422).send({ message: error.message })
    if (error instanceof BasketError) return reply.code(422).send({ message: error.message })
    if (error instanceof ApiFailure) return reply.code(503).send({ message: error.message })
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined
    return fail(reply, typeof status === 'number' ? status : 500)
  })
}

function registerStock(app: FastifyInstance, { stock }: Store) {
  if (!stock) return
  app.put('/api/stock/reservation', async request => {
    const input = stockChangeSchema.safeParse(request.body)
    if (!input.success) throw new StockError('Check the reservation and quantities.')
    return stock.reserve(input.data, staffActor(request))
  })
}

function registerCounter(app: FastifyInstance, store: Store) {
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
  app.post('/api/checkout', async (request, reply) => {
    const input = checkoutSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    return store.checkout(input.data, staffActor(request))
  })
}

function registerProduction(app: FastifyInstance, store: Store) {
  registerRecipes(app, store.recipes)
  registerBatches(app, store.batches)
  if (store.purchases) registerPurchases(app, store.purchases)
  if (store.waste) registerWaste(app, store.waste)
  if (store.replenishments) registerReplenishment(app, store.replenishments)
  if (store.inventory) registerInventory(app, store.inventory)
  if (store.planningCalendar) registerPlanningCalendar(app, store.planningCalendar)
  if (store.procurement) registerProcurement(app, store.procurement)
  if (store.materials) registerMaterials(app, store.materials)
  registerMaterialBook(app, store)
}

export function buildApp(
  store: Store, assistant?: Assistant, keys = createCredentials(), staff?: StaffOptions, secure = false,
  app: FastifyInstance = Fastify({ bodyLimit: 16 * 1024 }),
) {
  protectRequests(app)
  const directory = registerStaff(app, staff, store.directory, secure)
  if (store.company) registerOrganization(app, store.company, directory)
  if (store.books) registerBooks(app, store.books)
  else if (store.company?.books && store.company.saveBook) {
    registerBooks(app, {
      books: store.company.books.bind(store.company),
      saveBook: store.company.saveBook.bind(store.company),
    })
  }
  if (store.activity) registerActivity(app, store.activity)
  if (store.dashboard) registerDashboard(app, store.dashboard)
  if (store.logos) registerLogos(app, store.logos)
  const currentAI = registerSettings(app, store.settings, keys, assistant, store.logos)
  if (store.intelligence) registerIntelligence(app, store.intelligence)
  if (store.productionAdvice) registerAdvice(app, store.productionAdvice, currentAI, keys)
  app.get('/api/status', async () => ({ assistant: (await currentAI()).enabled }))
  if (store.carts) registerCarts(app, store.carts)
  registerStock(app, store)
  registerCounter(app, store)
  registerHolds(app, store.holds)
  registerProduction(app, store)
  if (store.closing) registerClosing(app, store.closing, directory, store.shortages)
  registerPrompts(app, store, currentAI, keys)
  registerInsights(app, store, currentAI, keys, directory)
  return app
}
