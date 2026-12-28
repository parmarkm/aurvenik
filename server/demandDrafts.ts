import type { FastifyInstance } from 'fastify'
import { CompanyError } from '../shared/company'
import { demandDraftCommand } from '../shared/demandDrafts'
import type { DemandDraftService } from './ports/demandDrafts'
import { identity } from './staffIdentity'

export function registerDemandDrafts(app: FastifyInstance, service: DemandDraftService) {
  const path = '/api/company/demand-drafts'
  app.get(path, request => service.read(identity(request)))
  app.put(path, request => {
    const parsed = demandDraftCommand.safeParse(request.body)
    if (!parsed.success) throw new CompanyError('Review the invoice, draft details or bank account before confirming.', 400)
    return service.save(parsed.data, identity(request))
  })
}
