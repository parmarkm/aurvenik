import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import { amendHoldSchema, HoldError, holdClaimSchema, holdInputSchema } from '../shared/holds'
import { staffActor } from './staff'

type Holds = Services['holds']
const identifier = holdInputSchema.pick({ operationId: true })

function registerClaims(app: FastifyInstance, holds: Holds) {
  for (const action of ['claim', 'release'] as const) {
    app.post('/api/holds/' + action, async request => {
      const input = holdClaimSchema.safeParse(request.body)
      if (!input.success) throw new HoldError('Check the order and reservation IDs.', 400)
      return holds[action](input.data)
    })
  }
}

export function registerHolds(app: FastifyInstance, holds: Holds) {
  registerClaims(app, holds)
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
  app.post('/api/holds/discard', async request => {
    const input = identifier.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.discard(input.data.operationId)
  })
}
