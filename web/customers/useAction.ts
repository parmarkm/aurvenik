import { useLayoutEffect, useRef, useState } from 'react'
import { ApiError, request } from '../request'
import type { Busy } from './types'

// Erasure in another tab can unmount this form with a request still in flight.
function useRequest() {
  const running = useRef(false)
  const active = useRef(true)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const last = useRef<unknown>(null)
  return { running, active, last }
}

// A transport failure leaves the outcome unknown. Only repeat that exact request.
export function useAction<T>(activity: Busy, write = true) {
  const { running, active, last } = useRequest()
  const [failure, fail] = useState<ApiError>()
  const deliveryFailed = failure?.issue === 'delivery' && failure.status === 503
  const retry = !!failure && write && failure.status >= 500 && !deliveryFailed
  const setError = (message: string) => fail(message ? new ApiError(message, 400) : undefined)
  async function run(url: string, data: unknown, done: (result: T) => void, method = 'POST') {
    if (activity.busy || running.current) return
    running.current = true
    if (!retry) last.current = data
    activity.setBusy(true)
    setError('')
    try {
      const result = await request<T>(url, last.current, method)
      if (active.current) done(result)
    } catch (e) {
      fail(e instanceof ApiError ? e : new ApiError('No confirmation received. Retry this request.', 503))
    } finally {
      running.current = false
      activity.setBusy(false)
    }
  }
  return { run, error: failure?.message, retry, setError, deliveryFailed, conflict: failure?.status === 409 }
}
