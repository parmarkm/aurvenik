import { useState } from 'react'
import type { BookingStatus, HandoverApproval } from '../../shared/preorders/counter'
import { newId } from '../operation'
import { ApiError, request } from '../request'

type Run = (operation: () => Promise<void>) => Promise<void>

async function recordHandover(reference: number, proof: string) {
  const approval: HandoverApproval = { id: newId(), reference, proof, confirmed: true }
  try {
    return await request<BookingStatus>('/api/pickups/handover', approval, 'PUT')
  } catch (cause) {
    if (cause instanceof ApiError && cause.status < 500) throw cause
    throw new ApiError(
      `Handover uncertain. Check pickup for B${reference} and reconcile with the Owner. Do not release the order again.`, 503)
  }
}

export function usePickupStatus(run: Run, pending: boolean, clearDraft: () => void) {
  const [reference, setReference] = useState('')
  const [result, show] = useState<BookingStatus>()

  function clear() {
    show(undefined)
    clearDraft()
  }

  function editReference(value: string) {
    clear()
    setReference(value)
  }

  function handover() {
    const proof = result?.handoverProof
    if (pending || !result?.handover || !proof || reference !== 'B' + result.reference) return
    return run(async () => {
      show(undefined)
      show(await recordHandover(result.reference, proof))
    })
  }

  return { reference, result, show, clear, editReference, handover }
}
