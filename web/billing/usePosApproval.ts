import { useEffect, useRef, useState } from 'react'
import type { PosDraft, PosEntry, PosPreview, PosView } from '../../shared/posBilling'
import { newId } from '../operation'
import { ApiError, request } from '../request'
import { endpoint, type Guards } from './navigation'
import { draftConfig } from './PosRules'

const url = endpoint + '/pos'
type Pending = { input: PosDraft; preview: PosPreview }
type Phase = 'ready' | 'busy' | 'retry' | 'stale'

export function usePosData() {
  const [view, show] = useState<PosView>()
  const [error, fail] = useState('')
  const [version, bump] = useState(0)
  useEffect(() => {
    let live = true
    request<PosView>(url)
      .then(data => { if (live) show(data) })
      .catch(cause => { if (live) fail(cause instanceof ApiError ? cause.message : 'Could not load POS billing.') })
    return () => { live = false }
  }, [version])
  function reload() {
    show(undefined)
    fail('')
    bump(n => n + 1)
  }
  return { view, error, reload }
}

async function review(view: PosView, form?: FormData) {
  const { companyId, revision } = view
  const config = form ? draftConfig(form) : null
  const input = { id: newId(), companyId, revision, config }
  return { input, preview: await request<PosPreview>(url + '/preview', input) }
}

function useChanges(guards: Guards) {
  const [pending, set] = useState<Pending>()
  const [error, report] = useState('')
  const [phase, update] = useState<Phase>('ready')
  function clear() {
    set(undefined)
    report('')
    update('ready')
  }
  function fail(cause: unknown) {
    const retry = !!pending && (!(cause instanceof ApiError) || cause.status >= 500)
    guards.block(retry)
    if (!retry) set(undefined)
    update(retry ? 'retry' : cause instanceof ApiError && cause.status === 409 ? 'stale' : 'ready')
    report(retry ? 'Approval unconfirmed. Retry to recover the same result.' :
      cause instanceof Error ? cause.message : 'Check the changes and try again.')
  }
  return { error, pending, phase, set, update, report, clear, fail }
}

export function usePosApproval(view: PosView, guards: Guards, saved: (entry: PosEntry) => void) {
  const state = useChanges(guards)
  const { pending, set, fail, report, update, phase } = state
  const lock = useRef(false)
  async function submit(form?: FormData) {
    if (lock.current || phase === 'stale') return
    lock.current = true
    guards.block(true)
    update('busy')
    report('')
    try {
      if (pending) saved(await request<PosEntry>(url, { ...pending.input, proof: pending.preview.proof }, 'PUT'))
      else set(await review(view, form))
      guards.block(false)
      update('ready')
    } catch (cause) {
      fail(cause)
    } finally {
      lock.current = false
    }
  }
  return { ...state, submit }
}
