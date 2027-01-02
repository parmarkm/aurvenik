import { kitchenAllowed, kitchenApproval, kitchenNumber, type KitchenAction } from '../shared/kitchen/progress'
import { DirectoryError } from '../shared/directory'
import { identity } from './staffIdentity'
import type { Services } from './ports'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { amendHoldSchema, cancelHoldSchema, cancellationKeySchema, HoldError, holdClaimSchema, holdInputSchema } from '../shared/holds'
import { staffActor } from './staff'

type Holds = Services['holds']
const identifier = holdInputSchema.pick({ operationId: true })

function registerClaims(app: FastifyInstance, holds: Holds) {
  for (const action of ['claim', 'release'] as const) {
    app.post('/api/holds/' + action, async request => {
      const input = holdClaimSchema.safeParse(request.body)
      if (!input.success) throw new HoldError('Check the order and reservation IDs.', 400)
      return action === 'claim' ? holds.claim(input.data, staffActor(request)) : holds.release(input.data)
    })
  }
}

async function sameCounter(request: FastifyRequest, reply: FastifyReply) {
  const origin = request.headers.origin
  const site = request.headers['sec-fetch-site']
  if (site === 'same-site' || site === 'cross-site' || (origin !== undefined && origin !== request.protocol + '://' + request.host)) {
    return reply.code(403).send({ message: 'Open the counter directly to review this ticket.' })
  }
}

function registerCancellations(app: FastifyInstance, holds: Holds) {
  app.get('/api/holds/:operationId/cancellation-review', { preHandler: sameCounter }, async request => {
    const input = identifier.safeParse(request.params)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    if (!holds.reviewCancellation) throw new HoldError('Cancellation review is unavailable on this counter.', 409)
    return holds.reviewCancellation(input.data.operationId, staffActor(request))
  })
  app.post('/api/holds/cancel', { preHandler: sameCounter }, async request => {
    const input = cancelHoldSchema.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the kitchen cancellation details.', 400)
    if (!holds.cancelHeldOrder) throw new HoldError('Kitchen cancellations are unavailable on this counter.', 409)
    return holds.cancelHeldOrder(input.data, staffActor(request))
  })
  app.get('/api/holds/cancellations/:key', { preHandler: sameCounter }, async request => {
    const input = cancellationKeySchema.safeParse((request.params as { key: string }).key)
    if (!input.success) throw new HoldError('Check the KOT number or cancellation reference.', 400)
    if (!holds.readCancellation) throw new HoldError('Cancellation notices are unavailable on this counter.', 409)
    return holds.readCancellation(input.data, staffActor(request))
  })
}

function registerLegacyDiscard(app: FastifyInstance, holds: Holds) {
  app.post('/api/holds/discard', { preHandler: sameCounter }, async request => {
    const input = identifier.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.discard(input.data.operationId)
  })
}

function kitchenAccess(request: FastifyRequest, holds: Holds, action: KitchenAction | 'ticket' | 'queue') {
  const user = identity(request)
  if (!kitchenAllowed(user.role, action)) throw new DirectoryError('Your role does not allow this kitchen action.', 403)
  if (!holds.kitchen) throw new HoldError('The kitchen queue is unavailable on this counter.', 409)
  return { user, kitchen: holds.kitchen }
}

function registerKitchen(app: FastifyInstance, holds: Holds) {
  app.get('/api/holds/kitchen', { preHandler: sameCounter }, async request => {
    const { user, kitchen } = kitchenAccess(request, holds, 'queue')
    return kitchen.queue(user)
  })
  app.get('/api/holds/kitchen/:number', { preHandler: sameCounter }, async request => {
    const { user, kitchen } = kitchenAccess(request, holds, 'ticket')
    const raw = (request.params as { number: string }).number
    const number = kitchenNumber.safeParse(/^\d{1,10}$/.test(raw) ? Number(raw) : undefined)
    if (!number.success) throw new HoldError('Check the kitchen ticket number.', 400)
    return kitchen.ticket(number.data, user)
  })
  app.put('/api/holds/kitchen', { preHandler: sameCounter }, async request => {
    const input = kitchenApproval.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the ticket and confirm the kitchen action.', 400)
    const { user, kitchen } = kitchenAccess(request, holds, input.data.action)
    return kitchen.confirm(input.data, user)
  })
}

export function registerHolds(app: FastifyInstance, holds: Holds) {
  registerKitchen(app, holds)
  registerClaims(app, holds)
  registerCancellations(app, holds)
  registerLegacyDiscard(app, holds)
  app.get('/api/holds/:operationId/ticket', async request => {
    const input = identifier.safeParse(request.params)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.ticket(input.data.operationId)
  })
  app.get('/api/holds', async () => holds.list())
  app.post('/api/holds', async request => {
    const input = holdInputSchema.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the order name, quantities and items.', 400)
    return holds.hold(input.data, staffActor(request))
  })
  app.post('/api/holds/amend', async request => {
    const input = amendHoldSchema.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the kitchen amendment details.', 400)
    if (!holds.amend) throw new HoldError('Kitchen amendments are unavailable on this counter.', 409)
    return holds.amend(input.data, staffActor(request))
  })
}
