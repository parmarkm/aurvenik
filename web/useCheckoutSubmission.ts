import { useRef, useState } from 'react'
import type { Checkout, Sale } from '../shared/contracts'
import { checkout, ApiError } from './api'
import { staffStorageKey } from './staff-storage'

export const pendingCashKey = () => staffStorageKey('aurvenik.pending.cash.v1')

export type Payment = 'checking' | 'editing' | 'stock-rejected' | 'confirm' | 'sending' | 'retry' | 'rejected' | 'stale' | 'unavailable'

export function useCheckoutSubmission(order: Checkout, setPayment: (stage: Payment) => void, saved: (sale: Sale) => void) {
  const storage = pendingCashKey()
  const sending = useRef(false)
  const [stockIssue, explain] = useState('')
  async function pay() {
    if (sending.current || !order.items.length) return
    sending.current = true
    setPayment('sending')
    try {
      // A lost acknowledgement must keep the original payload, even after a reload.
      sessionStorage.setItem(storage, JSON.stringify(order))
      const paid = await checkout(order)
      sessionStorage.removeItem(storage)
      saved(paid)
    } catch (err) {
      if (err instanceof ApiError && [400, 409, 412, 422].includes(err.status)) {
        sessionStorage.removeItem(storage)
        if (err.status === 422 || err.status === 409) explain(err.message)
        setPayment(err.status === 422 ? 'stock-rejected' : err.status === 412 && (!order.claimId || order.cartCommand) ? 'stale' : 'rejected')
      } else setPayment('retry')
    } finally {
      sending.current = false
    }
  }
  return { pay, stockIssue, explain }
}
