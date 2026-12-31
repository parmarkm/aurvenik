import { useCallback, useEffect, useRef, useState } from 'react'
import type { StaffSession } from '../../shared/staff'
import { staffSession } from '../api'
import { selectStaffStorage } from '../staff-storage'

function useSessionChecks(refresh: (lock?: boolean) => void) {
  const channel = useRef<BroadcastChannel | undefined>(undefined)
  useEffect(() => {
    const changed = () => refresh(true)
    const visible = () => { if (!document.hidden) refresh() }
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('aurvenik-staff')
      channel.current.onmessage = changed
    }
    window.addEventListener('aurvenik:sign-in-required', changed)
    window.addEventListener('aurvenik:preorders', visible)
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    refresh()
    return () => {
      channel.current?.close()
      window.removeEventListener('aurvenik:sign-in-required', changed)
      window.removeEventListener('aurvenik:preorders', visible)
      window.removeEventListener('focus', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [refresh])
  return () => channel.current?.postMessage('changed')
}

function useSessionState() {
  const [session, set] = useState<StaffSession>()
  const [failed, fail] = useState(false)
  const activate = useCallback((next?: StaffSession) => {
    selectStaffStorage(next?.user?.username, next?.context)
    set(next)
    fail(false)
  }, [])
  return { session, failed, fail, activate }
}

// Share one read-only session check while private views overlap. The server
// never renews expiry on a read. Ordinary checkout needs no background traffic.
function usePrivateChecks(check: (lock: boolean, stillOpen: () => boolean) => void) {
  const views = useRef(0)
  const timer = useRef<number>(undefined)
  return useCallback(() => {
    if (views.current++ === 0) {
      const visible = () => { if (!document.hidden) check(false, () => views.current > 0) }
      visible()
      timer.current = window.setInterval(visible, 30_000)
    }
    return () => {
      if (--views.current === 0) window.clearInterval(timer.current)
    }
  }, [check])
}

export function useStaffSession() {
  const { session, failed, fail, activate } = useSessionState()
  const revision = useRef(0)
  const check = useCallback(async (lock: boolean, stillOpen?: () => boolean) => {
    const attempt = ++revision.current
    if (lock) activate()
    try {
      const next = await staffSession()
      if (attempt === revision.current) activate(next)
    } catch {
      // A late network error from an already closed menu must not interrupt POS.
      if (attempt === revision.current && (!stillOpen || stillOpen())) fail(true)
    }
  }, [activate, fail])
  const refresh = useCallback((lock = false) => check(lock), [check])
  const notify = useSessionChecks(refresh)
  const watch = usePrivateChecks(check)
  function enter(next: StaffSession) {
    revision.current++
    activate(next)
    notify()
  }
  return { session, failed, refresh, enter, watch }
}

export type SessionActions = Pick<ReturnType<typeof useStaffSession>, 'enter' | 'refresh'>
