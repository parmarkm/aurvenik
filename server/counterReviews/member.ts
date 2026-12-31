import type { FastifyInstance } from 'fastify'
import { memberRequest, memberResult } from '../../shared/membership'
import { fail } from '../http'
import type { Installed } from '../ports'
import { identity, sessionValid } from '../staffIdentity'

export function registerCounterMember(app: FastifyInstance, store: Installed) {
  app.post('/api/checkout/member', async (request, reply) => {
    const origin = request.headers.origin
    const context = request.headers['x-aurvenik-session']
    if (typeof context !== 'string' || !context || request.headers['sec-fetch-site'] === 'same-site' ||
        (origin !== undefined && origin !== request.protocol + '://' + request.host)) return fail(reply, 403)
    const input = memberRequest.safeParse(request.body)
    if (request.url.includes('?') || !input.success) return fail(reply, 400)
    if (!store.reviewCounterMember) return reply.code(503).send({ message: 'Membership checks are unavailable.' })
    const response = await store.reviewCounterMember(input.data, identity(request), context)
    if (!sessionValid(request)) return reply.code(401).send({ message: 'Sign in and check the member again.' })
    return memberResult.parse(response)
  })
}
