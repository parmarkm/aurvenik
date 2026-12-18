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
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    refresh()
    return () => {
      channel.current?.close()
      window.removeEventListener('aurvenik:sign-in-required', changed)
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

export function useStaffSession() {
  const { session, failed, fail, activate } = useSessionState()
  const revision = useRef(0)
  const refresh = useCallback(async (lock = false) => {
    const attempt = ++revision.current
    if (lock) activate()
    try {
      const next = await staffSession()
      if (attempt === revision.current) activate(next)
    } catch {
      if (attempt === revision.current) { activate(); fail(true) }
    }
  }, [activate, fail])
  const notify = useSessionChecks(refresh)
  function enter(next: StaffSession) {
    revision.current++
    activate(next)
    notify()
  }
  return { session, failed, refresh, enter }
}

export type SessionActions = Pick<ReturnType<typeof useStaffSession>, 'enter' | 'refresh'>
