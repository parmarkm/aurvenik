import type { FastifyInstance, FastifyRequest } from 'fastify'
import { CompanyError } from '../shared/company'
import { DirectoryError } from '../shared/directory'
import { receiptNumber, returnAllowed, returnConfirmation, returnRequest, type ReturnAction } from '../shared/returns'
import type { SaleReturnService } from './ports/returns'
import { identity } from './staffIdentity'

async function sameCounter(request: FastifyRequest) {
  const origin = request.headers.origin
  if (request.headers['sec-fetch-site'] === 'same-site' || (origin !== undefined && origin !== request.protocol + '://' + request.host)) {
    throw new DirectoryError('Open the counter directly to review sale returns.', 403)
  }
  if (request.url.includes('?')) throw new CompanyError('Use the exact receipt number only.', 400)
}

function operator(request: FastifyRequest, action: ReturnAction) {
  const user = identity(request)
  if (!returnAllowed(user.role, action)) throw new DirectoryError('Your role does not allow this sale return action.', 403)
  return user
}

export function registerSaleReturns(app: FastifyInstance, service: SaleReturnService) {
  const options = { preHandler: sameCounter }
  app.get('/api/sale-returns', options, async request => service.pending(operator(request, 'list')))
  app.get('/api/sale-returns/:receipt', options, async request => {
    const raw = (request.params as { receipt: string }).receipt
    const receipt = receiptNumber.safeParse(/^\d{1,10}$/.test(raw) ? Number(raw) : undefined)
    if (!receipt.success) throw new CompanyError('Check the receipt number.', 400)
    return service.lookup(receipt.data, operator(request, 'lookup'))
  })
  app.post('/api/sale-returns/review', options, async request => {
    const input = returnRequest.safeParse(request.body)
    if (!input.success) throw new CompanyError('Check the sale return details before review.', 400)
    return service.review(input.data, operator(request, input.data.action))
  })
  app.put('/api/sale-returns', options, async request => {
    const input = returnConfirmation.safeParse(request.body)
    if (!input.success) throw new CompanyError('Review and confirm the sale return action.', 400)
    return service.confirm(input.data, operator(request, input.data.request.action))
  })
}
