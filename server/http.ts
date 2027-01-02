import type { FastifyInstance, FastifyReply } from 'fastify'
import { CartError } from '../shared/carts'
import { CompanyError } from '../shared/company'
import { DirectoryError } from '../shared/directory'
import { MaterialError } from '../shared/materials'
import { ClosingError } from '../shared/closing'
import { BasketError } from '../shared/basket'
import { HoldError } from '../shared/holds'
import { BatchError } from '../shared/batches'
import { CustomerError } from '../shared/customers'
import { OtpSettingsError } from '../shared/otpSettings'
import { OtpError } from './customerOtp'
import { PayableError } from '../shared/payables'
import { StudioError } from '../shared/studio'
import { RecipeError } from '../shared/recipes'
import { ApiFailure } from './assistant/transport'
import { StockError } from '../shared/stock'
import { MenuError } from '../shared/products'
import { ReceiptLookupError } from './assistant'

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

export function fail(reply: FastifyReply, code: number) {
  const message = messages.get(code)
  if (message) return reply.code(code).send({ message })
  return reply.code(500).send({ message: 'Could not confirm the result. Try again.' })
}

export function protectRequests(app: FastifyInstance) {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    if (!request.url.startsWith('/api/') && !request.url.startsWith('/staff/')) return
    reply.header('Cache-Control', 'no-store')
    if (request.headers['sec-fetch-site'] === 'cross-site') return fail(reply, 403)
  })
  app.setNotFoundHandler((_request, reply) => fail(reply, 404))
  registerErrors(app)
}

function registerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof OtpSettingsError) return reply.code(error.statusCode).send({ message: error.message })
    if (error instanceof CustomerError || error instanceof OtpError) {
      const issue = error instanceof CustomerError ? 'customer' : 'delivery'
      return reply.code(error.statusCode).send({ message: error.message, issue })
    }
    if (error instanceof PayableError || error instanceof StudioError) return reply.code(error.statusCode).send({ message: error.message })
    if (error instanceof DirectoryError && 'issue' in error && error.issue === 'member' &&
        ['/api/checkout', '/api/checkout/validate'].includes(_request.url)) {
      return reply.code(422).send({ message: error.message, issue: 'member' })
    }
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
