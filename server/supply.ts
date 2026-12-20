import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { MaterialError } from '../shared/materials'
import type { SupplyService } from './ports/supply'
import { identity } from './staffIdentity'

export function registerSupply(app: FastifyInstance, store: SupplyService) {
  const path = '/api/materials/supply'
  app.get(path, async (request, reply) => {
    reply.header('cache-control', 'private, no-store')
    return store.read(identity(request))
  })
  app.put(path, { bodyLimit: 6 * 1024 * 1024 }, async request =>
    store.save(request.body as Parameters<SupplyService['save']>[0], identity(request)))
  app.get(path + '/:id/file', async (request, reply) => {
    reply.header('cache-control', 'private, no-store')
    const params = z.object({ id: z.uuid() }).safeParse(request.params)
    if (!params.success) throw new MaterialError('Choose a saved document.', 400)
    return store.file(params.data.id, identity(request))
  })
}
