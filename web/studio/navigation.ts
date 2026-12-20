import { lazy, useCallback, useRef, useState } from 'react'
import type { TrialIntent } from '../../shared/trialPrompt'
import type { StudioClient, StudioView } from '../studioClient'

export const tabs = {
  menu: 'Menu recipes', library: 'Recipe library', trials: 'Trials', production: 'Production recipes', import: 'Import',
}
export function destination({ action }: TrialIntent): StudioView {
  if (action === 'commitReference' || action === 'previewReference') return 'import'
  if (['renderSop', 'withdrawSop', 'getProductionHistory', 'reportDefect'].includes(action)) return 'production'
  if (['saveDraft', 'getReference', 'previewPick', 'saveProgramme', 'attachEvidence'].includes(action)) return 'library'
  return 'trials'
}

export function useStudio() {
  const guard = useRef<() => boolean>(() => true)
  const onLeave = useCallback((check: () => boolean) => {
    guard.current = check
    return () => { if (guard.current === check) guard.current = () => true }
  }, [])
  const [page, open] = useState<{
    view: keyof typeof tabs; key: number; intent?: TrialIntent; initial?: StudioClient['initial']
  }>({ view: 'menu', key: 0 })
  function go(view: keyof typeof tabs, intent?: TrialIntent, initial?: StudioClient['initial']) {
    const preserve = page.view === view && (view === 'import' || (view === 'library' && !initial &&
      !!intent && ['previewPick', 'attachEvidence', 'saveProgramme'].includes(intent.action)))
    if (!preserve && !guard.current()) return false
    open(prev => ({ view, intent, initial, key: preserve ? prev.key : prev.key + 1 }))
    return true
  }
  function prompt(intent: TrialIntent) { go(destination(intent), intent) }
  return { page, go, prompt, onLeave }
}

export const Studio = lazy(() => import('./Studio').then(m => ({ default: m.Studio })))
