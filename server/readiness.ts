import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { readinessSchema, matchReview } from '../shared/readiness'
import type { Checkout } from '../shared/contracts'
import { StockError } from '../shared/stock'
import type { Installed } from './ports'
import { staffActor } from './staff'
import { fail } from './http'

async function local(request: FastifyRequest, reply: FastifyReply) {
  const origin = request.headers.origin
  if (request.headers['sec-fetch-site'] === 'same-site' ||
    (origin !== undefined && origin !== request.protocol + '://' + request.host)) return fail(reply, 403)
}

export function registerReadiness(app: FastifyInstance, store: Installed) {
  app.post('/api/checkout/readiness', { preHandler: local }, async (request, reply) => {
    const input = readinessSchema.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    if (!store.reviewSaleReadiness) return { version: 1, status: 'unavailable', issues: [] }
    return store.reviewSaleReadiness(input.data, staffActor(request))
  })
}

export async function validateReview(store: Installed, order: Checkout, actor: string) {
  if (!store.reviewSaleReadiness) throw new StockError('Sale readiness unavailable. Check again.')
  matchReview(await store.reviewSaleReadiness(order, actor), order.reviewRef)
}
