import type { OtpView } from '../../shared/otpSettings'
import { OtpError, configuredDelivery, createCustomerOtp, type CustomerOtp, type OtpGateway } from '../customerOtp'
import type { OtpRuntime, OtpSettingsStore } from '../ports/otpSettings'

export type InitialGateway = CustomerOtp | OtpGateway

// In this single-instance application, a save must not slip between verifying
// a code and persisting its proof. No checkout or unrelated work takes this lock.
function sequence() {
  let pending = Promise.resolve()
  return function run<T>(operation: () => Promise<T>) {
    const result = pending.then(operation)
    pending = result.then(() => {}, () => {})
    return result
  }
}

async function resolve(store?: OtpSettingsStore, initial?: InitialGateway): Promise<OtpRuntime> {
  const saved = await store?.current()
  if (saved?.revision) return saved
  if (initial && 'url' in initial) return { revision: 0, enabled: true, ...initial }
  return { revision: 0, enabled: false, url: '' }
}

function project({ revision, url, enabled, token }: OtpRuntime): OtpView {
  return { revision, enabled, url, hasToken: !!token }
}

function adapter(initial?: InitialGateway) {
  let cached: { revision: number; service: CustomerOtp } | undefined
  function resolveService(config: OtpRuntime) {
    if (!config.revision && initial && 'send' in initial) return initial
    if (cached && cached.revision !== config.revision) cached = undefined
    if (!config.enabled || !config.token) return
    if (!cached) {
      const deliver = configuredDelivery({ url: config.url, token: config.token })
      if (!deliver) return
      cached = { revision: config.revision, service: createCustomerOtp({ deliver }) }
    }
    return cached.service
  }
  function forget(id: string) {
    cached?.service.forget?.(id)
    if (initial && 'send' in initial) initial.forget?.(id)
  }
  return { resolveService, forget }
}

function status(config: OtpRuntime, initial?: InitialGateway) {
  const injected = !config.revision && initial && 'send' in initial
  return { enabled: !!injected || (config.enabled && !!config.token) }
}

export function otpRuntime(store?: OtpSettingsStore, initial?: InitialGateway) {
  const run = sequence()
  const service = adapter(initial)
  const current = () => resolve(store, initial)
  function use<T>(work: (otp: CustomerOtp) => Promise<T>) {
    return run(async () => {
      const otp = service.resolveService(await current())
      if (!otp) throw new OtpError('Customer OTP is off or unavailable. Continue without verification.', 503)
      return work(otp)
    })
  }
  return {
    use,
    erase: <T>(id: string, operation: () => Promise<T>) => run(async () => {
      const result = await operation()
      service.forget(id)
      return result
    }),
    view: async () => project(await current()),
    status: async () => status(await current(), initial),
    save: run,
  }
}
