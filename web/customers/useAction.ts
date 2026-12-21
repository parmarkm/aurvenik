import { useRef, useState } from 'react'
import { ApiError, request } from '../request'
import type { Busy } from './types'

// A transport failure leaves the outcome unknown. Only repeat that exact request.
export function useAction<T>(activity: Busy, write = true) {
  const running = useRef(false)
  const [failure, fail] = useState<ApiError>()
  const deliveryFailed = failure?.issue === 'delivery' && failure.status === 503
  const retry = !!failure && write && failure.status >= 500 && !deliveryFailed
  const setError = (message: string) => fail(message ? new ApiError(message, 400) : undefined)
  const last = useRef<unknown>(null)
  async function run(url: string, data: unknown, done: (result: T) => void, method = 'POST') {
    if (activity.busy || running.current) return
    running.current = true
    if (!retry) last.current = data
    activity.setBusy(true)
    setError('')
    try {
      const result = await request<T>(url, last.current, method)
      done(result)
    } catch (e) {
      fail(e instanceof ApiError ? e : new ApiError('No confirmation received. Retry this request.', 503))
    } finally {
      running.current = false
      activity.setBusy(false)
    }
  }
  return { run, error: failure?.message, retry, setError, deliveryFailed, conflict: failure?.status === 409 }
}
