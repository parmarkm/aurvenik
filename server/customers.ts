import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  confirmCodeSchema, CustomerError, customerSchema, lookupSchema, requestCodeSchema, type CustomerRef,
} from '../shared/customers'
import type { CustomerOtp, OtpTarget } from './customerOtp'
import { registerOtpSettings, type InitialGateway } from './otpSettings'
import type { OtpSettingsStore } from './ports/otpSettings'
import { sessionCurrent } from './operator'
import type { CustomerService } from './ports/customers'
import { identity } from './staffIdentity'

function active() {
  if (!sessionCurrent()) throw new CustomerError('Sign in to continue.', 403)
}

async function target(service: CustomerService, request: FastifyRequest, { id, revision }: CustomerRef) {
  const session = request.headers['x-aurvenik-session']
  if (!session || typeof session !== 'string') throw new CustomerError('Sign in again to verify the phone.', 403)
  const user = identity(request)
  const customer = await service.target({ id, revision }, user)
  active()
  const phone = customer.profile.phone
  const binding: OtpTarget = { id, revision, phone, actor: user.username, session }
  return { binding, current: customer.revision }
}

async function send(service: CustomerService, otp: CustomerOtp, request: FastifyRequest) {
  const input = requestCodeSchema.safeParse(request.body)
  if (!input.success) throw new CustomerError('Confirm permission to send a code to this customer.')
  const { binding, current } = await target(service, request, input.data)
  if (current !== binding.revision) throw new CustomerError('Customer details changed. Find the customer again.', 409)
  const challenge = await otp.send(binding, input.data.operationId)
  active()
  return challenge
}

async function confirm(service: CustomerService, otp: CustomerOtp, request: FastifyRequest) {
  const input = confirmCodeSchema.safeParse(request.body)
  if (!input.success) throw new CustomerError('Check the verification request and six-digit code.')
  const { binding } = await target(service, request, input.data)
  const { code, ...ref } = input.data
  const evidence = otp.verify(binding, ref.challengeId, code, ref.operationId)
  return service.verify({ ...ref, verifiedAt: evidence.verifiedAt }, identity(request))
}

export function registerCustomers(
  app: FastifyInstance, service: CustomerService, initial?: InitialGateway, settings?: OtpSettingsStore,
) {
  const withOtp = registerOtpSettings(app, settings, initial)
  app.post('/api/customers/lookup', async request => {
    const input = lookupSchema.safeParse(request.body)
    if (!input.success) throw new CustomerError('Enter a valid phone and confirm permission to look up the customer.')
    return service.lookup(input.data, identity(request))
  })
  app.put('/api/customers', async request => {
    const input = customerSchema.safeParse(request.body)
    if (!input.success) throw new CustomerError('Check customer details and permission to save.')
    return service.save(input.data, identity(request))
  })
  app.post('/api/customers/otp', request => withOtp(otp => send(service, otp, request)))
  app.post('/api/customers/verify', request => withOtp(otp => confirm(service, otp, request)))
}
