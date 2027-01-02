import type { FastifyRequest } from 'fastify'
import type { StaffIdentity, StaffScope } from '../shared/staff'
import type { WorkforceService } from './ports/workforce'
import { denyAssignment } from './workforce'

const scopes = new WeakMap<FastifyRequest, StaffScope>()
export const requestScope = (request: FastifyRequest) => scopes.get(request)

const wastePath = '/api/batches/:number/waste/:location'

export function siteDuty(request: FastifyRequest): 'dispatch' | 'productReceipt' | 'materialReceipt' | 'shortage' | undefined {
  const path = request.routeOptions.url
  if (path === '/api/materials/supply' || path === '/api/materials/supply/:id/file') return 'materialReceipt'
  if (request.method !== 'PUT') return
  if (path === wastePath && (request.body as { expiredTransfer?: boolean } | undefined)?.expiredTransfer === true) {
    const location = (request.params as { location: string }).location
    const duty = location === 'bakery' ? 'dispatch' : 'productReceipt'
    const scope = requestScope(request)
    if (scope && !scope[duty]) denyAssignment()
    return duty
  }
  if (path === '/api/materials/receipts' || path === '/api/materials/bills') return 'materialReceipt'
  if (path === '/api/purchases' || path === '/api/batches/:number/receipts') return 'productReceipt'
  if (path === '/api/batches/:number/dispatches') return 'dispatch'
  if (path === '/api/closing/shortages') return 'shortage'
}

export async function checkAssignment(request: FastifyRequest, user: StaffIdentity, service?: WorkforceService) {
  const path = request.routeOptions.url ?? ''
  if (user.role === 'admin') return false
  const duty = siteDuty(request)
  const shortage = path === '/api/closing/shortages'
  const refund = path.startsWith('/api/preorder-refunds') || path.startsWith('/api/sale-returns')
  if (!duty && !shortage && !refund && path !== wastePath && path !== '/api/assistant') return false
  const scope = await service?.scope(user)
  if (scope?.blocked) denyAssignment()
  if (scope) scopes.set(request, scope)
  if (shortage) return user.role === 'executive-chef' && !!scope?.review.length
  if (duty && duty !== 'shortage' && scope && !scope[duty]) denyAssignment()
  return false
}
