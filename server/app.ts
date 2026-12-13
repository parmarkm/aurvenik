import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify'
import { z } from 'zod'
import { checkoutSchema } from '../shared/contracts'
import { basketSchema, BasketError } from '../shared/basket'
import { catalog } from '../shared/catalog'
import { proposeOrder } from './assistant/order'
import { askSales } from './assistant'
import { createCredentials, type Credentials } from './assistant/credentials'
import { ApiFailure } from './assistant/transport'
import { registerSettings } from './settings'
import type { openStore } from './store'

type Store = Pick<Awaited<ReturnType<typeof openStore>>, 'checkout' | 'today' | 'settings'>
type Assistant = Parameters<typeof askSales>[2]

const question = z.strictObject({ prompt: z.string().trim().min(1).max(500) })
const orderRequest = question.extend({ basket: basketSchema })
const messages = new Map([
  [400, 'Check the request and try again.'],
  [403, 'Open the counter directly to use this service.'],
  [404, 'Page or operation not found.'],
  [409, 'This checkout ID belongs to a different order. Review today’s sales.'],
  [413, 'The request is too large.'],
  [415, 'Send a JSON request.'],
  [422, 'Ask for today’s total sales or sale count.'],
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
    if (!request.url.startsWith('/api/')) return
    reply.header('Cache-Control', 'no-store')
    if (request.headers['sec-fetch-site'] === 'cross-site') return fail(reply, 403)
  })
  app.setNotFoundHandler((_request, reply) => fail(reply, 404))
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof BasketError) return reply.code(422).send({ message: error.message })
    if (error instanceof ApiFailure) return reply.code(503).send({ message: error.message })
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined
    return fail(reply, typeof status === 'number' ? status : 500)
  })
}

function registerPrompts(
  app: FastifyInstance, store: Store, currentAI: ReturnType<typeof registerSettings>, keys: Credentials,
) {
  app.post('/api/assistant/order', async (request, reply) => {
    const input = orderRequest.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    const config = await currentAI()
    if (!config.enabled) return reply.code(503).send({ message: 'Enable AI in Settings or use the menu.' })
    const key = config.requiresKey ? await keys.read(config.baseUrl) : undefined
    return proposeOrder(input.data.prompt, input.data.basket, catalog, config, key)
  })
  app.post('/api/assistant', async (request, reply) => {
    const input = question.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    const config = await currentAI()
    if (!config.enabled) return fail(reply, 503)
    const key = config.requiresKey ? await keys.read(config.baseUrl) : undefined
    return askSales(input.data.prompt, store.today, config, key)
  })
}

export function buildApp(store: Store, assistant?: Assistant, keys = createCredentials()) {
  const app = Fastify({ bodyLimit: 16 * 1024 })
  protectRequests(app)
  const currentAI = registerSettings(app, store.settings, keys, assistant)
  app.get('/api/status', async () => ({ assistant: (await currentAI()).enabled }))
  app.get('/api/sales/today', async () => store.today())
  app.post('/api/checkout', async (request, reply) => {
    const input = checkoutSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    return store.checkout(input.data)
  })
  registerPrompts(app, store, currentAI, keys)
  return app
}
