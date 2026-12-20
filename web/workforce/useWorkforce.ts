import { useEffect, useState } from 'react'
import { workforcePrompt, type WorkforceIntent } from '../../shared/workforcePrompt'
import type { Workforce } from '../../shared/workforce'
import { request } from '../request'
import { accountAccess } from './summary'

export const endpoint = '/api/staff/employees'
type View = 'accounts' | WorkforceIntent

function useSnapshot(enabled: boolean) {
  const [version, reload] = useState(0)
  const [data, set] = useState<Workforce | null>()
  useEffect(() => {
    if (!enabled) return
    let active = true
    request<Workforce>(endpoint)
      .then(book => { if (active) set(book) })
      .catch(() => { if (active) set(null) })
    return () => { active = false }
  }, [enabled, version])
  function refresh() {
    set(undefined)
    reload(n => n + 1)
  }
  return { data, refresh }
}

export function useWorkforce(enabled: boolean, revision: number) {
  const { data, refresh } = useSnapshot(enabled)
  const [view, open] = useState<View>('accounts')
  const [message, say] = useState('')
  const stale = !!data && data.directory.revision !== revision
  function select(next: View, notice = '') {
    say(notice)
    open(next)
  }
  function command(text: string) {
    const next = enabled && workforcePrompt(text)
    select(next || 'accounts')
    return !!next
  }
  function saved(notice: string) {
    select({ action: 'list' }, notice)
    refresh()
  }
  const access = (username: string) => enabled ? accountAccess(stale ? null : data, username) : ''
  return { data, view, message, select, command, saved, stale, access }
}

export type Panel = ReturnType<typeof useWorkforce>
