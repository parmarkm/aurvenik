import { upiAttemptId } from '../../shared/upiSandbox'

export function sandboxReference() {
  const value = new URLSearchParams(window.location.search).get('sandbox-upi')
  const result = upiAttemptId.safeParse(value)
  return result.success ? result.data : undefined
}
