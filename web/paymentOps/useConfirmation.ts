import { useRef, useState } from 'react'
import { ApiError, request } from '../request'
import { staffStorageKey } from '../staff-storage'

type Options<T, R> = {
  key: string; endpoint: string; parse: (value: unknown) => T; saved: (value: R) => void
}
function restore<T>(key: string, parse: (value: unknown) => T) {
  const saved = sessionStorage.getItem(key)
  if (!saved) return
  try { return parse(JSON.parse(saved)) } catch { sessionStorage.removeItem(key) }
}

export function usePaymentConfirmation<T, R>({ key: name, endpoint, parse, saved }: Options<T, R>) {
  const key = staffStorageKey(name)
  const [pending, remember] = useState(() => restore(key, parse))
  const [busy, block] = useState(false)
  const [error, explain] = useState('')
  const running = useRef(false)
  function clear() { sessionStorage.removeItem(key); remember(undefined) }
  async function confirm(input: T) {
    if (running.current) return
    running.current = true
    block(true)
    explain('')
    try {
      sessionStorage.setItem(key, JSON.stringify(input))
      remember(input)
      const result = await request<R>(endpoint, input, 'PUT')
      clear()
      saved(result)
    } catch (cause) {
      if (cause instanceof ApiError && [400, 409].includes(cause.status)) clear()
      explain(cause instanceof Error ? cause.message : 'Unable to confirm the operation.')
    } finally { block(false); running.current = false }
  }
  return { pending, busy, error, confirm }
}
