import { useEffect, useRef, useState } from 'react'
import { refundCommand, type RefundCommand, type RefundEvent, type RefundRow } from '../../shared/advanceRefunds'
import { ApiError, request } from '../request'
import { staffStorageKey } from '../staff-storage'

const endpoint = '/api/preorder-refunds'

export function useRefundList() {
  const [rows, show] = useState<RefundRow[]>()
  const [error, explain] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    explain('')
    request<RefundRow[]>(endpoint).then(next => { if (active) show(next) })
      .catch(cause => { if (active) explain(cause.message) })
    return () => { active = false }
  }, [version])
  return { rows, error, reload: () => refresh(i => i + 1) }
}

function restore(key: string) {
  const saved = sessionStorage.getItem(key)
  if (!saved) return
  try { return refundCommand.parse(JSON.parse(saved)) } catch { sessionStorage.removeItem(key) }
}

function definiteFailure(cause: unknown) {
  return cause instanceof ApiError && (cause.status === 400 || cause.status === 403 || cause.status === 409)
}

function usePendingRefund() {
  const key = staffStorageKey('aurvenik.pending.advance-refund.v1')
  const [pending, remember] = useState(() => restore(key))
  return { pending, remember(input?: RefundCommand) {
    if (input) sessionStorage.setItem(key, JSON.stringify(input))
    else sessionStorage.removeItem(key)
    remember(input)
  } }
}

export function useRefundConfirmation(saved: (event?: RefundEvent) => void) {
  const { pending, remember } = usePendingRefund()
  const [busy, setBusy] = useState(false)
  const [error, explain] = useState('')
  const lock = useRef(false)
  async function post(input: RefundCommand) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    explain('')
    try {
      remember(input)
      const result = await request<RefundEvent>(endpoint + '/' + input.action, input, 'PUT')
      remember()
      saved(result)
    } catch (cause) {
      if (definiteFailure(cause)) { remember(); saved() }
      explain(cause instanceof Error ? cause.message : 'Could not record the refund action.')
    } finally { setBusy(false); lock.current = false }
  }
  return { pending, busy, error, post }
}
