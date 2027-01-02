import { returnConfirmation, type ReturnConfirmation, type ReturnView } from '../../shared/returns'
import { ApiError, request } from '../request'
import { staffStorageKey } from '../staff-storage'

export const path = '/api/sale-returns'
const storage = () => staffStorageKey('aurvenik.pending.sale-return.v1')
export const message = (cause: unknown) => cause instanceof ApiError
  ? cause.message : 'Could not reach the counter. Check your connection and try again.'

export function recover() {
  const key = storage()
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? { pending: returnConfirmation.parse(JSON.parse(raw)) } : {}
  } catch {
    return { error: 'Cannot read the last confirmation. Check with the Owner before returning money.' }
  }
}

type Outcome = { saved?: ReturnView; pending?: ReturnConfirmation; error?: string }

export async function save(command: ReturnConfirmation): Promise<Outcome> {
  const key = storage()
  try {
    sessionStorage.setItem(key, JSON.stringify(command))
  } catch {
    return { error: 'Browser storage unavailable. No confirmation sent. Enable session storage to continue.' }
  }
  try {
    const saved = await request<ReturnView>(path, command, 'PUT')
    sessionStorage.removeItem(key)
    return { saved }
  } catch (cause) {
    if (cause instanceof ApiError && [400, 403, 409].includes(cause.status)) {
      sessionStorage.removeItem(key)
      return { error: cause.message }
    }
    return { pending: command }
  }
}
