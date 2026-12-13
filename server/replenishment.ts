import type { FastifyInstance } from 'fastify'
import { BatchError } from '../shared/batches'
import { replenishmentSchema } from '../shared/replenishment'
import type { replenishmentStore } from './store/replenishment'

function batchNumber(value: string) {
  const number = Number(value)
  if (!/^\d+$/.test(value) || number < 1 || number > 2147483647) throw new BatchError('Check the batch number.', 400)
  return number
}

export function registerReplenishment(app: FastifyInstance, store: ReturnType<typeof replenishmentStore>) {
  app.put<{ Params: { number: string } }>('/api/batches/:number/replenishments', async request => {
    const input = replenishmentSchema.safeParse(request.body)
    if (!input.success) throw new BatchError('Check the request and quantity.', 400)
    return store.request(batchNumber(request.params.number), input.data)
  })
  app.put<{ Params: { number: string } }>('/api/batches/:number/replenishments/cancel', async request => {
    const input = replenishmentSchema.pick({ operationId: true }).safeParse(request.body)
    if (!input.success) throw new BatchError('Check the request ID.', 400)
    return store.cancel(batchNumber(request.params.number), input.data.operationId)
  })
}
