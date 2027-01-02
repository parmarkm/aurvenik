import { useRef, useState } from 'react'
import type { TenderAllocation } from '../shared/tender'
import { paymentSchema, type Checkout, type Sale } from '../shared/contracts'
import { checkout, ApiError, releasePayment } from './api'
import { staffStorageKey } from './staff-storage'

export const pendingCashKey = () => staffStorageKey('aurvenik.pending.cash.v1')

export type Payment = 'checking' | 'editing' | 'stock-rejected' | 'confirm' | 'sending' | 'retry' | 'rejected' | 'stale' | 'unavailable'

// Only the retry can submit the reviewed customer and original payment claim.
// Neither can be recycled into later edits or a hold after a failed retry.
export function restoreCash(text: string) {
  const checkout = paymentSchema.parse(JSON.parse(text))
  const draft = { ...checkout }
  delete draft.member
  delete draft.customer
  delete draft.linkConsent
  delete draft.claimId
  delete draft.reviewRef
  delete draft.tender
  return { checkout, draft }
}

function pendingPayment(storage: string, order: Checkout) {
  const prior = sessionStorage.getItem(storage)
  if (prior) return restoreCash(prior).checkout
  const checkout = paymentSchema.parse(order)
  sessionStorage.setItem(storage, JSON.stringify(checkout))
  return checkout
}

async function rejected(order: Checkout, submitted: Checkout, error: ApiError, explain: (message: string) => void): Promise<Payment> {
  const { operationId, cartCommand, claimId, menuRevision = 0, items, service } = submitted
  // A reload lost the in-memory reservation. On a definite rejection release
  // the exact claim without sharing the customer reference with either API.
  if (claimId && !order.claimId) {
    const input = cartCommand
      ? { operationId, cartCommand, claimId, menuRevision, items, service }
      : { operationId, claimId }
    await releasePayment(input).catch(() => undefined)
    if (!cartCommand && error.status === 422) {
      explain(error.message + ' Reopen the original held order and review its quantities before trying again.')
      return 'rejected'
    }
  }
  if (error.status === 422 || error.status === 409) explain(error.message)
  if (error.status === 422) return 'stock-rejected'
  if (error.status === 412 && (!claimId || cartCommand)) return 'stale'
  return 'rejected'
}

function useCheckoutFailure(order: Checkout, storage: string) {
  const [stockIssue, describe] = useState('')
  const [customerIssue, flagCustomer] = useState(false)
  const [memberIssue, flagMember] = useState(false)
  const explain = (message: Parameters<typeof describe>[0], member = false) => {
    flagCustomer(false)
    flagMember(member)
    describe(message)
  }
  async function recover(error: unknown, submitted?: Checkout): Promise<Payment> {
    if (!submitted || !(error instanceof ApiError) || ![400, 409, 412, 422].includes(error.status)) return 'retry'
    sessionStorage.removeItem(storage)
    flagCustomer(error.issue === 'customer')
    flagMember(!!error.memberIssue)
    return rejected(order, submitted, error, describe)
  }
  return { recover, stockIssue, explain, ...(customerIssue && { customerIssue }), ...(memberIssue && { memberIssue }) }
}

export function useCheckoutSubmission(order: Checkout, setPayment: (stage: Payment) => void, saved: (sale: Sale) => void) {
  const storage = pendingCashKey()
  const sending = useRef(false)
  const { recover, ...feedback } = useCheckoutFailure(order, storage)
  async function pay(tender?: TenderAllocation, reviewRef?: string) {
    if (sending.current || !order.items.length) return
    sending.current = true
    feedback.explain('')
    setPayment('sending')
    let submitted: Checkout | undefined
    try {
      // A lost acknowledgement must keep the original payload, even after a reload.
      submitted = pendingPayment(storage, { ...order, tender, reviewRef })
      const paid = await checkout(submitted)
      sessionStorage.removeItem(storage)
      saved(paid)
    } catch (err) {
      setPayment(await recover(err, submitted))
    } finally {
      sending.current = false
    }
  }
  return { pay, ...feedback }
}
