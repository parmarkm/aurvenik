import type { FastifyInstance } from 'fastify'
import { HoldError, holdInputSchema } from '../shared/holds'
import type { openStore } from './store'

type Holds = Awaited<ReturnType<typeof openStore>>['holds']
const discard = holdInputSchema.pick({ operationId: true })

export function registerHolds(app: FastifyInstance, holds: Holds) {
  app.get('/api/holds', async () => holds.list())
  app.post('/api/holds', async request => {
    const input = holdInputSchema.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the order name, quantities and items.', 400)
    return holds.hold(input.data)
  })
  app.post('/api/holds/discard', async request => {
    const input = discard.safeParse(request.body)
    if (!input.success) throw new HoldError('Check the held order ID.', 400)
    return holds.discard(input.data.operationId)
  })
}
