import { useEffect, useState } from 'react'

export function useLiveUpdates(refresh: () => void, enabled = true) {
  const [live, setLive] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const source = typeof EventSource === 'function' ? new EventSource('/api/dashboard/events') : undefined
    if (source) {
      source.onmessage = () => { setLive(true); refresh() }
      source.onerror = () => setLive(false)
    }
    // Keep estimates, cutoff and expiry correct even during a quiet shift.
    const timer = setInterval(refresh, 30000)
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      source?.close()
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, enabled])
  return live
}
