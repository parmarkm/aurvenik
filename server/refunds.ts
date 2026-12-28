import type { FastifyInstance, FastifyRequest } from 'fastify'
import { approveRefund, recordRefund, refundAccess } from '../shared/advanceRefunds'
import { DirectoryError } from '../shared/directory'
import { CompanyError } from '../shared/company'
import type { RefundService } from './ports/refunds'
import { identity } from './staffIdentity'

function refundUser(request: FastifyRequest, action: Parameters<typeof refundAccess>[1]) {
  const user = identity(request)
  if (!refundAccess(user.role, action)) throw new DirectoryError('Your role does not allow this refund action.', 403)
  return user
}

export function registerRefunds(app: FastifyInstance, service: RefundService) {
  const path = '/api/preorder-refunds'
  app.get(path, request => service.read(refundUser(request, 'list')))
  app.put(path + '/approve', request => {
    const user = refundUser(request, 'approve')
    const input = approveRefund.safeParse(request.body)
    if (!input.success) throw new CompanyError('Check the advance, payment method and approval reason.', 400)
    return service.save(input.data, user)
  })
  app.put(path + '/record', request => {
    const user = refundUser(request, 'record')
    const input = recordRefund.safeParse(request.body)
    if (!input.success) throw new CompanyError('Choose an approved refund and check the optional payment reference.', 400)
    return service.save(input.data, user)
  })
}
