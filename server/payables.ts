import type { FastifyInstance } from 'fastify'
import type { PayableInput } from '../shared/payables'
import type { PayablesService } from './ports/payables'
import { identity } from './staffIdentity'

export function registerPayables(app: FastifyInstance, service: PayablesService) {
  app.get('/api/company/payables', request => service.read(identity(request)))
  app.put<{ Body: PayableInput }>('/api/company/payables', request => service.save(request.body, identity(request)))
}
