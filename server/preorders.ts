import type { FastifyInstance } from 'fastify'
import type { PickupService, PreorderSettings } from './ports/preorders'
import { identity } from './staffIdentity'

export function registerPreorderSettings(app: FastifyInstance, service: PreorderSettings) {
  const path = '/api/settings/preorders'
  app.get(path, req => service.read(identity(req)))
  app.post<{ Body: Parameters<PreorderSettings['review']>[0] }>(path + '/review', req => service.review(req.body, identity(req)))
  app.put<{ Body: Parameters<PreorderSettings['save']>[0] }>(path, req => service.save(req.body, identity(req)))
}

export function registerPickups(app: FastifyInstance, service: PickupService) {
  const path = '/api/pickups'
  const handover = service.handover?.bind(service)
  if (handover) {
    app.put<{ Body: Parameters<typeof handover>[0] }>(path + '/handover', req => handover(req.body, identity(req)))
  }
  app.get(path, req => service.read(identity(req)))
  app.post<{ Body: Parameters<PickupService['lookup']>[0] }>(path + '/lookup', req => service.lookup(req.body, identity(req)))
  app.post<{ Body: Parameters<PickupService['review']>[0] }>(path + '/review', req => service.review(req.body, identity(req)))
  app.put<{ Body: Parameters<PickupService['save']>[0] }>(path, req => service.save(req.body, identity(req)))
}
