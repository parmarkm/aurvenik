import { useEffect, useRef, useState } from 'react'
import { cancelHoldSchema, type CancelHold, type Held } from '../../shared/holds'
import type { CancellationReview, KitchenCancellation } from '../../shared/kitchen'
import { ApiError, cancelHeldOrder, reviewCancellation } from '../api'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'
import type { Order } from '../order'

const storage = () => staffStorageKey('aurvenik.pending.cancellation.v1')
type State = {
  review?: CancellationReview
  pending?: CancelHold
  saved?: KitchenCancellation
  error?: string
}

export function pendingCancellation(): State | undefined {
  const raw = sessionStorage.getItem(storage())
  if (!raw) return
  try {
    return { pending: cancelHoldSchema.parse(JSON.parse(raw)) }
  } catch {
    sessionStorage.removeItem(storage())
    return { error: 'The last request is unreadable. Check the KOT and contact the kitchen before continuing.' }
  }
}

function unsaved(held: Held, order: Order) {
  if (held.operationId !== order.operationId) return false
  return order.service !== held.service || order.items.length !== held.items.length
    || order.items.some(item => !held.items.some(saved =>
      item.productId === saved.productId && item.quantity === saved.quantity))
}

function useReview(held: Held | undefined, order: Order, restored?: State) {
  const [state, show] = useState<State>(restored ?? {})
  const orderId = held?.operationId
  const changed = held && unsaved(held, order)
  useEffect(() => {
    if (restored || !orderId) return
    if (changed) {
      show({ error: 'Resolve unsaved changes to this order before cancellation.' })
      return
    }
    let active = true
    reviewCancellation(orderId).then(review => {
      if (active) show({ review })
    }).catch(error => {
      if (active) show({ error: error instanceof ApiError ? error.message : 'Could not check this order. Reopen Held orders.' })
    })
    return () => { active = false }
  }, [orderId, changed, restored])
  return { state, show }
}

function failure(error: unknown, command: CancelHold, key: string): State {
  if (error instanceof ApiError && [400, 403, 409, 412, 422].includes(error.status)) {
    sessionStorage.removeItem(key)
    return { error: error.message + ' Reopen Held orders to refresh.' }
  }
  return { pending: command, error: 'No confirmation received. Check with the kitchen and retry this same request.' }
}

export function useCancellation(held: Held | undefined, order: Order, restored?: State) {
  const { state, show } = useReview(held, order, restored)
  const { busy, submit } = useSubmission(order, show)
  function confirm() {
    if (state.pending) return submit(state.pending)
    if (held && state.review && !unsaved(held, order)) {
      return submit({ operationId: newId(), orderId: held.operationId, expectedRevision: state.review.revision })
    }
  }
  return { ...state, busy, confirm }
}

function useSubmission(order: Order, show: (state: State) => void) {
  const sending = useRef(false)
  const [busy, wait] = useState(false)
  async function submit(command: CancelHold) {
    if (sending.current) return
    const key = storage()
    sending.current = true
    wait(true)
    try {
      sessionStorage.setItem(key, JSON.stringify(command))
      const saved = await cancelHeldOrder(command)
      sessionStorage.removeItem(key)
      show({ saved })
      if (order.operationId === command.orderId) order.release()
      else if (order.menu.data.stock) order.menu.refreshStock()
    } catch (error) {
      show(failure(error, command, key))
    } finally {
      sending.current = false
      wait(false)
    }
  }
  return { busy, submit }
}
