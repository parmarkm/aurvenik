import type { FastifyInstance, FastifyRequest } from 'fastify'
import { otpChangeSchema, OtpSettingsError } from '../../shared/otpSettings'
import { hasStaffPermission } from '../../shared/staff'
import { sessionCurrent } from '../operator'
import type { OtpSettingsStore } from '../ports/otpSettings'
import { identity } from '../staffIdentity'
import { otpRuntime, type InitialGateway } from './runtime'

export type { InitialGateway } from './runtime'

function owner(request: FastifyRequest) {
  const user = identity(request)
  if (!hasStaffPermission(user.role, 'admin') || !sessionCurrent()) {
    throw new OtpSettingsError('Sign in as Owner to manage customer verification.', 403)
  }
  return user
}

export function registerOtpSettings(app: FastifyInstance, store?: OtpSettingsStore, initial?: InitialGateway) {
  const runtime = otpRuntime(store, initial)
  app.get('/api/customers/otp', runtime.status)
  const use = Object.assign(runtime.use, { erase: runtime.erase })
  if (!store) return use
  app.get('/api/settings/otp', async request => {
    owner(request)
    const view = await runtime.view()
    owner(request)
    return view
  })
  app.put('/api/settings/otp', async request => {
    const input = otpChangeSchema.safeParse(request.body)
    if (!input.success) throw new OtpSettingsError('Check the gateway URL, bearer token and settings revision.')
    return runtime.save(async () => {
      const view = await store.save(input.data, owner(request))
      owner(request)
      return view
    })
  })
  return use
}
