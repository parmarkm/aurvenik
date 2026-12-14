import { useCallback, useEffect, useState } from 'react'
import type { DashboardData } from '../../shared/dashboard'
import { getDashboard } from '../api'

type Feed = { data?: DashboardData; stale: boolean; loading: boolean }

function useUpdates(refresh: () => void) {
  const [live, setLive] = useState(false)
  useEffect(() => {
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
  }, [refresh])
  return live
}

export function useDashboard() {
  const [feed, set] = useState<Feed>({ loading: true, stale: false })
  const [revision, load] = useState(0)
  const refresh = useCallback(() => load(value => value + 1), [])
  const live = useUpdates(refresh)
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      set(current => ({ ...current, loading: true }))
      getDashboard().then(data => {
        if (active) set({ data, loading: false, stale: false })
      }).catch(() => {
        if (active) set(current => ({ ...current, loading: false, stale: true }))
      })
    }, 80)
    return () => { active = false; clearTimeout(timer) }
  }, [revision])
  return { ...feed, live, refresh }
}
