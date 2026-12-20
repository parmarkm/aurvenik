import type { FastifyInstance } from 'fastify'
import type { CheckInput, RuleInput } from '../shared/tax'
import type { TaxService } from './ports/tax'
import { staffActor } from './staff'

export function registerTax(app: FastifyInstance, tax: TaxService) {
  app.get('/api/company/tax', async () => tax.read())
  app.put<{ Body: RuleInput }>('/api/company/tax/rules', async request =>
    tax.saveRule(request.body, staffActor(request)))
  app.put<{ Body: CheckInput }>('/api/company/tax/checks', { bodyLimit: 128 * 1024 }, async request =>
    tax.saveCheck(request.body, staffActor(request)))
}
