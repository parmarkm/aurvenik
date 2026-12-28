import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { advanceApproval, advanceDraft } from '../shared/advances'
import { CompanyError } from '../shared/company'
import { billApprovalSchema, billDraftSchema } from '../shared/billing'
import { posApprovalSchema, posDraftSchema } from '../shared/posBilling'
import type { AdvanceService, BillingService, PosBillingService } from './ports/billing'
import { identity } from './staffIdentity'

const route = '/api/company/billing'
const registerQuery = z.strictObject({
  receipt: z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.int32().positive()).optional(),
})
const documentRequest = z.strictObject({ id: z.uuid() })

function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new CompanyError('Check the billing details and review the proposal again.', 400)
  return result.data
}

export function registerBilling(app: FastifyInstance, billing: BillingService) {
  app.get(route, request => billing.read(identity(request), checked(registerQuery, request.query).receipt))
  app.post(route + '/preview', request => billing.preview(checked(billDraftSchema, request.body), identity(request)))
  app.put(route, request => billing.save(checked(billApprovalSchema, request.body), identity(request)))
  app.post(route + '/document', request => billing.document(checked(documentRequest, request.body).id, identity(request)))
}

export function registerPosBilling(app: FastifyInstance, service: PosBillingService) {
  const path = route + '/pos'
  app.get(path, request => service.read(identity(request)))
  app.post(path + '/preview', { bodyLimit: 96 * 1024 }, request =>
    service.preview(checked(posDraftSchema, request.body), identity(request)))
  app.put(path, { bodyLimit: 96 * 1024 }, request =>
    service.save(checked(posApprovalSchema, request.body), identity(request)))
}

export function registerAdvances(app: FastifyInstance, service: AdvanceService) {
  const path = '/api/preorder-advances'
  app.get(path, request => service.read(identity(request)))
  app.post(path + '/preview', request => service.preview(checked(advanceDraft, request.body), identity(request)))
  app.put(path, request => service.save(checked(advanceApproval, request.body), identity(request)))
}
