import type { FastifyInstance } from 'fastify'
import { DirectoryError } from '../shared/directory'
import type { PosSites, Workforce, WorkforceInput } from '../shared/workforce'
import type { WorkforceService } from './ports/workforce'
import { sessionValid, staffActor } from './staffIdentity'

function posSites({ company, sites, revision, mapping, directory }: Workforce): PosSites {
  return {
    company, revision, mapping, directoryRevision: directory.revision,
    sites: sites.filter(site => site.companyId === company?.id),
  }
}

export function registerWorkforce(app: FastifyInstance, service: WorkforceService, revoke: (username: string) => void) {
  app.get('/api/settings/pos', async (request, reply) => {
    if (request.url.includes('?')) throw new DirectoryError('Open POS settings without parameters.', 400)
    const view = posSites(await service.read())
    if (!sessionValid(request)) return reply.code(401).send({ message: 'Sign in to review POS settings.' })
    return view
  })
  app.get('/api/staff/employees', () => service.read())
  app.put<{ Body: WorkforceInput }>('/api/staff/employees', request =>
    service.save(request.body, staffActor(request), revoke))
}

export function denyAssignment(): never {
  throw new DirectoryError('Your account is not assigned to this duty.', 403)
}
