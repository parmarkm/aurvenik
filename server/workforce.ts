import type { FastifyInstance } from 'fastify'
import { DirectoryError } from '../shared/directory'
import type { WorkforceInput } from '../shared/workforce'
import type { WorkforceService } from './ports/workforce'
import { staffActor } from './staffIdentity'

export function registerWorkforce(app: FastifyInstance, service: WorkforceService, revoke: (username: string) => void) {
  app.get('/api/staff/employees', () => service.read())
  app.put<{ Body: WorkforceInput }>('/api/staff/employees', request =>
    service.save(request.body, staffActor(request), revoke))
}

export function denyAssignment(): never {
  throw new DirectoryError('Your account is not assigned to this duty.', 403)
}
