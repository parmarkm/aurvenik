import type { FastifyInstance } from 'fastify'
import type { PreorderSettings } from './ports/preorders'
import { identity } from './staffIdentity'

export function registerPreorderSettings(app: FastifyInstance, service: PreorderSettings) {
  const path = '/api/settings/preorders'
  app.get(path, req => service.read(identity(req)))
  app.post<{ Body: Parameters<PreorderSettings['review']>[0] }>(path + '/review', req => service.review(req.body, identity(req)))
  app.put<{ Body: Parameters<PreorderSettings['save']>[0] }>(path, req => service.save(req.body, identity(req)))
}
