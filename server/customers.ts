import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  confirmCodeSchema, CustomerError, customerErasureSchema, privateLookup, privateReview, privateSave, privateSend,
  privatePermissions, type Customer, type CustomerRef,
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
  const input = privateSend.safeParse(request.body)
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
  const result = await service.verify({ ...ref, verifiedAt: evidence.verifiedAt }, identity(request))
  return summary(result)
}

// Only the dedicated review operation may disclose optional profile fields.
// A successful code or a retried save must not bypass this boundary.
function summary(customer: Customer) {
  active()
  const { name, phone, contact, campaign } = customer.profile
  const { id, revision, verifiedAt } = customer
  const profile = { name: Array.from(name)[0], phone: phone.slice(-4), contact, campaign }
  return { id, revision, profile, ...(verifiedAt && { verifiedAt }) }
}

async function lookup(service: CustomerService, request: FastifyRequest) {
  const input = privateLookup.safeParse(request.body)
  if (!input.success) throw new CustomerError('Check the notice, phone number and permission to search.')
  const user = identity(request)
  const { phone, consent } = input.data
  const customer = service.find ? await service.find({ phone, consent }, user)
    : (await service.lookup({ phone, consent }, user)).customer
  await service.auditAccess?.('lookup', user, customer ? { id: customer.id, revision: customer.revision } : undefined)
  active()
  return { customer: customer && summary(customer), orders: [] }
}

async function disclose(service: CustomerService, request: FastifyRequest, purpose: 'details' | 'history') {
  const parsed = privateReview.safeParse(request.body)
  if (!parsed.success) throw new CustomerError('Ask for permission to review this information.')
  const { id, revision } = parsed.data
  const user = identity(request)
  const customer = await service.target({ id, revision }, user)
  if (customer.revision !== revision) throw new CustomerError('Customer details changed. Find the customer again.', 409)
  if (purpose === 'history' && !service.history) throw new CustomerError('Order history is unavailable.', 503)
  const result = purpose === 'history' ? await service.history!({ id, revision }, user) : customer
  await service.auditAccess?.(purpose, user, { id, revision })
  active()
  return result
}

async function save(service: CustomerService, request: FastifyRequest) {
  const input = privateSave.safeParse(request.body)
  if (!input.success) throw new CustomerError('Check the privacy notice, customer details and permission to save.')
  const { notice, id, revision, profile, operationId, consent } = input.data
  const approval = { id, revision, profile, operationId, consent }
  return summary(await service.save(approval, identity(request), notice))
}

async function preferences(service: CustomerService, request: FastifyRequest) {
  const input = privatePermissions.safeParse(request.body)
  if (!input.success) throw new CustomerError('Confirm the customer’s communication choices.')
  if (!service.permissions) throw new CustomerError('Customer permissions are unavailable.', 503)
  return summary(await service.permissions(input.data, identity(request)))
}

export function registerCustomers(
  app: FastifyInstance, service: CustomerService, initial?: InitialGateway, settings?: OtpSettingsStore,
) {
  const withOtp = registerOtpSettings(app, settings, initial)
  app.post('/api/customers/lookup', request => lookup(service, request))
  app.post('/api/customers/permissions', request => preferences(service, request))
  app.post('/api/customers/details', request => disclose(service, request, 'details'))
  app.post('/api/customers/history', request => disclose(service, request, 'history'))
  app.put('/api/customers', request => save(service, request))
  app.post('/api/customers/otp', request => withOtp(otp => send(service, otp, request)))
  app.post('/api/customers/verify', request => withOtp(otp => confirm(service, otp, request)))
  app.post('/api/customers/erase', async request => {
    const input = customerErasureSchema.safeParse(request.body)
    if (!input.success) throw new CustomerError('Confirm identity, retention review and profile erasure.')
    return withOtp.erase(input.data.id, async () => {
      active()
      if (!service.erase) throw new CustomerError('Customer erasure is unavailable.', 503)
      return service.erase(input.data, identity(request))
    })
  })
}
