import type { FastifyInstance } from 'fastify'
import { CompanyError } from '../shared/company'
import { sandboxUpiDecision, sandboxUpiStart, upiAttemptId } from '../shared/upiSandbox'
import type { SandboxUpiService } from './ports/upiSandbox'
import { identity } from './staffIdentity'

function check<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }, value: unknown) {
  const input = schema.safeParse(value)
  if (!input.success) throw new CompanyError('Review the sandbox UPI reference and bill details.', 400)
  return input.data
}

export function registerSandboxUpi(app: FastifyInstance, service: SandboxUpiService) {
  const base = '/api/upi-sandbox'
  const panel = '/api/settings/upi-sandbox'
  app.get(base, request => service.available(identity(request)))
  app.post(base, request => service.begin(check(sandboxUpiStart, request.body), identity(request)))
  app.get<{ Params: { id: string } }>(base + '/:id', request => service.status(check(upiAttemptId, request.params.id), identity(request)))
  app.post<{ Params: { id: string } }>(base + '/:id/cancel', request => service.cancel(check(upiAttemptId, request.params.id), identity(request)))
  app.post<{ Params: { id: string } }>(base + '/:id/finish', request => service.finish(check(upiAttemptId, request.params.id), identity(request)))
  app.get<{ Querystring: { id?: string } }>(panel, request => {
    const { id } = request.query
    return service.list(identity(request), id === undefined ? undefined : check(upiAttemptId, id))
  })
  app.put(panel, request => service.simulate(check(sandboxUpiDecision, request.body), identity(request)))
}
