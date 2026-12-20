import { useCallback, useEffect, useRef } from 'react'
import type { Formula } from '../../shared/formula'
import type { StudioClient } from '../studioClient'
import { openingPane, prepare, type Pane, type Seed } from './model'

type Navigation = {
  client: StudioClient; seed: Seed; formula: Formula; reason: string
  go: (pane: Pane) => void; close: () => void; switchDraft: (seed?: Seed) => void
}

function useLeaveCheck(client: StudioClient, dirty: boolean) {
  const saved = useRef(false)
  const check = useCallback(() =>
    !dirty || saved.current || window.confirm('Discard the unsaved changes to this draft?'), [dirty])
  useEffect(() => client.onLeave?.(check), [client.onLeave, check])
  useEffect(() => {
    if (!dirty) return
    function guard(event: BeforeUnloadEvent) {
      if (!saved.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  return { check, saved }
}

export function useDraftNavigation({ client, formula, seed, reason, go, close, switchDraft }: Navigation) {
  const previous = useRef(client.intent)
  const dirty = reason !== seed.reason || JSON.stringify(formula) !== JSON.stringify(seed.formula)
  const { check, saved } = useLeaveCheck(client, dirty)
  useEffect(() => {
    const next = client.intent
    if (!next || previous.current === next) return
    previous.current = next
    const same = (!next.sku || next.sku === formula.sku) && (!next.productId || next.productId === formula.productId)
    if (same) go(openingPane(client))
    else if (check()) switchDraft(prepare(client))
  }, [client, formula, go, switchDraft, check])
  return () => {
    saved.current = true
    close()
  }
}
