import type { FastifyInstance, FastifyRequest } from 'fastify'
import { approveRefund, recordRefund, refundAccess } from '../shared/advanceRefunds'
import { DirectoryError } from '../shared/directory'
import { CompanyError } from '../shared/company'
import type { PreorderSettings } from './ports/preorders'
import type { RefundService } from './ports/refunds'
import { identity } from './staffIdentity'

async function refundUser(request: FastifyRequest, action: Parameters<typeof refundAccess>[1], settings?: PreorderSettings) {
  const user = identity(request)
  const grant = await settings?.access(user)
  const allowed = grant ? (action === 'list' ? grant.actions.some(a => a === 'approve' || a === 'record')
    : grant.actions.includes(action)) : refundAccess(user.role, action)
  if (!allowed) throw new DirectoryError('Your role does not allow this refund action.', 403)
  return user
}

export function registerRefunds(app: FastifyInstance, service: RefundService, settings?: PreorderSettings) {
  const path = '/api/preorder-refunds'
  app.get(path, async request => service.read(await refundUser(request, 'list', settings)))
  app.put(path + '/approve', async request => {
    const user = await refundUser(request, 'approve', settings)
    const input = approveRefund.safeParse(request.body)
    if (!input.success) throw new CompanyError('Check the advance, payment method and approval reason.', 400)
    return service.save(input.data, user)
  })
  app.put(path + '/record', async request => {
    const user = await refundUser(request, 'record', settings)
    const input = recordRefund.safeParse(request.body)
    if (!input.success) throw new CompanyError('Choose an approved refund and check the optional payment reference.', 400)
    return service.save(input.data, user)
  })
}
