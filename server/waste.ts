import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { BatchError } from '../shared/batches'
import { wasteDecisionSchema, wasteInputSchema, wasteLocation } from '../shared/waste'
import { maxLogoBytes, validLogo } from './logo-png'
import { staffActor } from './staff'

const batch = z.coerce.number().int().min(1).max(2147483647)
const id = z.uuid()
const path = '/api/batches/:number/waste'

function photoIsValid(data: string) {
  const bytes = Buffer.from(data, 'base64')
  return bytes.length <= maxLogoBytes && bytes.toString('base64') === data && validLogo(bytes)
}

function registerReport(app: FastifyInstance, store: Pick<Services['waste'], 'report'>) {
  app.put<{ Params: { number: string; location: string } }>(
    path + '/:location', { bodyLimit: 4 * Math.ceil(maxLogoBytes / 3) + 8192 }, async request => {
      const number = batch.safeParse(request.params.number)
      const location = wasteLocation.safeParse(request.params.location)
      const input = wasteInputSchema.safeParse(request.body)
      if (!number.success || !location.success || !input.success || !photoIsValid(input.data.photo)) {
        throw new BatchError('Enter a quantity and reason and attach a valid photo.', 400)
      }
      return store.report(number.data, location.data, input.data, staffActor(request))
    },
  )
}

function registerDecision(app: FastifyInstance, store: Pick<Services['waste'], 'decide'>) {
  app.put<{ Params: { number: string; id: string } }>(path + '/:id/decision', async request => {
    const number = batch.safeParse(request.params.number)
    const key = id.safeParse(request.params.id)
    const input = z.strictObject({ decision: wasteDecisionSchema }).safeParse(request.body)
    if (!number.success || !key.success || !input.success) throw new BatchError('Check the waste decision.', 400)
    return store.decide(number.data, key.data, input.data.decision, staffActor(request))
  })
}

export function registerWaste(app: FastifyInstance, store: Services['waste']) {
  registerReport(app, store)
  registerDecision(app, store)
  app.get<{ Params: { id: string } }>('/api/waste/photos/:id', async (request, reply) => {
    const key = id.safeParse(request.params.id)
    const photo = key.success ? await store.photo(key.data) : undefined
    if (!photo) return reply.code(404).send({ message: 'Waste photo not found.' })
    return reply.type('image/png').header('Cross-Origin-Resource-Policy', 'same-origin').send(Buffer.from(photo, 'base64'))
  })
}
