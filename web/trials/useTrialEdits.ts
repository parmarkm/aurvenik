import { useEffect, useRef, useState } from 'react'
import type { StudioClient } from '../studioClient'
import { useLeaveWarning } from '../useLeaveWarning'

function useGuard(client: StudioClient) {
  const mark = useRef(false)
  const [dirty, set] = useState(false)
  useLeaveWarning(dirty)
  function change(value: boolean) {
    mark.current = value
    set(value)
  }
  function leave() {
    if (mark.current && !window.confirm('Discard unsaved trial entries?')) return false
    change(false)
    return true
  }
  useEffect(() => client.onLeave?.(leave), [client.onLeave])
  return { dirty, change, leave }
}

export function useTrialEdits(client: StudioClient) {
  const { dirty, change, leave } = useGuard(client)
  const confirm: StudioClient['confirm'] = (action, summary, saved) => {
    client.confirm(action, summary, receipt => {
      change(false)
      saved?.(receipt)
    })
  }
  return { dirty, mark: () => change(true), leave, client: { ...client, confirm } }
}

export function useMaterials(client: StudioClient, id: string) {
  const opened = useRef(false)
  useEffect(() => {
    if (client.intent?.action !== 'linkTrialIssue' || !client.intent.materials || opened.current) return
    opened.current = true
    client.inventory(id)
  }, [client, id])
}
