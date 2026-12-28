import { useEffect, useRef, useState } from 'react'
import { advanceApproval, type AdvanceApproval, type AdvanceDraft, type AdvanceReceipt, type AdvanceReview, type AdvanceView } from '../../shared/advances'
import { ApiError, request } from '../request'
import { staffStorageKey } from '../staff-storage'

const endpoint = '/api/preorder-advances'

function restore(key: string) {
  const text = sessionStorage.getItem(key)
  if (text) return advanceApproval.parse(JSON.parse(text))
}

export function useAdvanceList() {
  const [view, show] = useState<AdvanceView>()
  const [error, explain] = useState('')
  function reload() {
    explain('')
    return request<AdvanceView>(endpoint).then(show).catch(cause => explain(cause.message))
  }
  useEffect(() => { void reload() }, [])
  return { view, error, reload }
}

function useAdvanceState(key: string) {
  const [pending, remember] = useState(() => restore(key))
  const [review, propose] = useState<AdvanceReview>()
  const [error, explain] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    explain('')
    try { await work() } catch (cause) {
      explain(cause instanceof Error ? cause.message : 'Could not confirm the advance.')
    } finally { setBusy(false); lock.current = false }
  }
  return { pending, remember, review, propose, busy, error, run }
}

async function confirmAdvance(input: AdvanceApproval, clear: () => void) {
  try {
    const result = await request<AdvanceReceipt>(endpoint, input, 'PUT')
    clear()
    return result
  } catch (cause) {
    if (cause instanceof ApiError && [400, 409].includes(cause.status)) clear()
    throw cause
  }
}

export function useAdvance(saved: (receipt: AdvanceReceipt) => void) {
  const key = staffStorageKey('aurvenik.pending.advance.v1')
  const state = useAdvanceState(key)
  const { pending, review, remember, propose, run } = state
  function clear() {
    sessionStorage.removeItem(key)
    remember(undefined)
    propose(undefined)
  }
  return {
    ...state,
    edit: () => propose(undefined),
    preview: (draft: AdvanceDraft) => run(async () => propose(await request<AdvanceReview>(endpoint + '/preview', draft))),
    confirm: () => run(async () => {
      const input = pending ?? (review && { ...review.draft, proof: review.proof })
      if (!input) return
      sessionStorage.setItem(key, JSON.stringify(input))
      remember(input)
      saved(await confirmAdvance(input, clear))
    }),
  }
}
