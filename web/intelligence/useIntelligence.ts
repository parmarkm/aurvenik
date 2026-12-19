import { useCallback, useEffect, useState } from 'react'
import type { IntelligenceReport } from '../../shared/intelligence/report'
import { request } from '../request'

type Result = { data?: IntelligenceReport; failed: boolean }
export type Feed = Result & { refresh: () => void }

export function useIntelligence() {
  const [result, set] = useState<Result>({ failed: false })
  const [revision, update] = useState(0)
  const refresh = useCallback(() => update(n => n + 1), [])
  useEffect(() => {
    let active = true
    let timer: number
    function retry() { if (!document.hidden) refresh() }
    async function read() {
      let wait = 15_000
      try {
        const data = await request<IntelligenceReport>('/api/intelligence')
        if (active) set({ data, failed: false })
        if (data.state === 'starting' || data.state === 'checking') wait = 2_000
      } catch { if (active) set(prior => ({ ...prior, failed: true })) }
      if (active) timer = window.setTimeout(retry, wait)
    }
    void read()
    document.addEventListener('visibilitychange', retry)
    return () => { active = false; clearTimeout(timer); document.removeEventListener('visibilitychange', retry) }
  }, [refresh, revision])
  return { ...result, refresh }
}
