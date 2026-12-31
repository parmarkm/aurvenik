import type { FastifyInstance } from 'fastify'
import { totalQuery } from '../shared/counterTotal'
import { fail } from './http'
import type { Installed } from './ports'
import { sessionValid, staffActor } from './staffIdentity'

export function registerCounterTotal(app: FastifyInstance, store: Installed) {
  app.post('/api/checkout/total', async (request, reply) => {
    const origin = request.headers.origin
    if (request.headers['sec-fetch-site'] === 'same-site' ||
        (origin !== undefined && origin !== request.protocol + '://' + request.host)) return fail(reply, 403)
    const input = totalQuery.safeParse(request.body)
    if (!input.success) return fail(reply, 400)
    if (!store.reviewCounterTotal) return reply.code(503).send({ message: 'Bill review is unavailable.' })
    const response = await store.reviewCounterTotal(input.data, staffActor(request))
    if (!sessionValid(request)) return reply.code(401).send({ message: 'Sign in and review the order again.' })
    return response
  })
}
