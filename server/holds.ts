import type { FastifyInstance } from 'fastify'
import { HoldError, holdClaimSchema, holdInputSchema } from '../shared/holds'
import { staffActor, staffRole } from './staff'
import type { openStore } from './store'

type Holds = Awaited<ReturnType<typeof openStore>>['holds']
const identifier = holdInputSchema.pick({ operationId: true })

export function registerHolds(app: FastifyInstance, holds: Holds) {
  for (const action of ['claim', 'release'] as const) {
    app.post('/api/holds/' + action, async request => {
      const input = holdClaimSchema.safeParse(request.body)
      if (!input.success) throw new HoldError('Check the order and reservation IDs.', 400)
      return holds[action](input.data)
    })
  }
  app.get('/api/holds/:operationId/ticket', async request => {
    const input = identifier.safeParse(request.params)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.ticket(input.data.operationId)
  })
  app.get('/api/holds', async () => holds.list())
  app.post('/api/holds', async request => {
    const input = holdInputSchema.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the order name, quantities and items.', 400)
    return staffRole(request) ? holds.hold(input.data, staffActor(request)) : holds.hold(input.data)
  })
  app.post('/api/holds/discard', async request => {
    const input = identifier.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.discard(input.data.operationId)
  })
}
