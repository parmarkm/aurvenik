import { useCallback, useEffect, useState } from 'react'
import type { DashboardData } from '../../shared/dashboard'
import { getDashboard } from '../api'
import { useLiveUpdates } from '../useLiveUpdates'

type Feed = { data?: DashboardData; stale: boolean; loading: boolean }

export function useDashboard() {
  const [feed, set] = useState<Feed>({ loading: true, stale: false })
  const [revision, load] = useState(0)
  const refresh = useCallback(() => load(value => value + 1), [])
  const live = useLiveUpdates(refresh)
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
  return { ...feed, live, refresh, revision }
}
