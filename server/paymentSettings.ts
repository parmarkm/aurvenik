import type { FastifyInstance } from 'fastify'
import { CompanyError } from '../shared/company'
import { paymentSettingsCommand } from '../shared/paymentSettings'
import { gatewayTest } from '../shared/paymentSettings/simulator'
import type { PaymentSettingsService } from './ports/paymentSettings'
import { identity } from './staffIdentity'

export function registerPaymentSettings(app: FastifyInstance, service: PaymentSettingsService) {
  const path = '/api/settings/payments'
  app.get('/api/payment-modes', () => service.counter())
  app.get(path, request => service.read(identity(request)))
  app.put(path, request => {
    const command = paymentSettingsCommand.safeParse(request.body)
    if (!command.success) throw new CompanyError('Choose enabled payment methods, defaults and split options.', 400)
    return service.save(command.data, identity(request))
  })
  app.post(path + '/simulate', request => {
    const input = gatewayTest.safeParse(request.body)
    if (!input.success) throw new CompanyError('Choose a simulated payment case.', 400)
    return service.simulate(input.data, identity(request))
  })
}
