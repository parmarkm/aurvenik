import { otpChangeSchema, type OtpView } from '../../../shared/otpSettings'
import type { OtpIntent } from './useOtpSection'

export type Fields = { enabled: boolean; url: string; token: string }

export function initialFields(view: OtpView, action: OtpIntent['action'] = 'open'): Fields {
  const enabled = action === 'open' ? view.enabled : action !== 'disable'
  return { enabled, url: enabled ? view.url : '', token: '' }
}

export function dirty(view: OtpView, fields: Fields) {
  return view.enabled !== fields.enabled ||
    (fields.enabled && (fields.url !== view.url || fields.token !== ''))
}

export function needsToken(view: OtpView, url: string) {
  return !view.hasToken || view.revision === 0 || url.trim() !== view.url
}

export function prepare(view: OtpView, { enabled, url, token }: Fields, operationId: string) {
  const base = { operationId, revision: view.revision, enabled }
  return otpChangeSchema.safeParse(enabled ? {
    ...base, url, ...(token || needsToken(view, url) ? { token } : {}),
  } : base)
}
