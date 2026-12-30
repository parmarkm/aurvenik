import { useSandboxPayment, type SandboxPayment } from './upiSandbox/usePayment'
import { useState } from 'react'
import type { TenderAllocation } from '../shared/tender'
import type { TenderChoice } from '../shared/tenderPrompt'
import type { Checkout, Sale } from '../shared/contracts'
import type { Held } from '../shared/holds'
import { useSaleReadiness } from './useSaleReadiness'
import { useClaim } from './holds/useClaim'
import { pendingCashKey, useCheckoutSubmission, type Payment } from './useCheckoutSubmission'
import { cashPayload, useCashCustomer } from './customerOrder'

function authorizedSubmission(payment: Payment, ready: () => boolean, submit: (tender?: TenderAllocation) => Promise<void>) {
  return (tender?: TenderAllocation) => {
    if (payment === 'retry' || (payment === 'confirm' && ready())) return submit(tender)
  }
}

export function usePayment(order: Checkout, reset: () => void, resumed?: Held) {
  const [payment, setPayment] = useState<Payment>(() => sessionStorage.getItem(pendingCashKey()) ? 'retry' : 'editing')
  const [paymentChoice, choose] = useState<TenderChoice>()
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const sandbox = useSandboxPayment(completeSandbox)
  const claim = useClaim(order, payment === 'confirm' && !sandbox.shown, () => setPayment('unavailable'))
  const customer = useCashCustomer(order)
  const { pay: submit, stockIssue, customerIssue, explain } = useCheckoutSubmission(cashPayload(claim.payload, customer.selected), setPayment, complete)
  const review = useSaleReadiness({ order, resumed, acquire: claim.acquire, change: setPayment, explain })
  const reviewed = { ...claim.payload, reviewRef: review.reviewRef }
  const controls: { inspect?: () => void; review?: typeof review.view; reviewed?: Checkout } = {
    inspect: () => check(true), review: review.view, reviewed,
  }

  async function check(preview: boolean, choice?: TenderChoice) {
    if (sandbox.command) return sandbox.show(true)
    choose(choice)
    return review.check(preview)
  }

  function complete(paid: Sale) {
    review.clear()
    claim.clear()
    setReceipt(paid)
    reset()
    setPayment('editing')
  }

  function completeSandbox(paid: Sale) {
    if (paid.operationId === order.operationId) return complete(paid)
    claim.cancel()
    setReceipt(paid)
    setPayment('editing')
  }

  function cancel() {
    review.clear()
    const status = sandbox.view?.status
    // Leaving an unresolved attempt is not permission to release its payment claim.
    if (!sandbox.command || (status && status !== 'pending' && status !== 'confirmed')) claim.cancel()
    if (payment === 'rejected') reset()
    if (payment === 'stock-rejected' && customerIssue) customer.forget()
    setPayment('editing')
    setReceipt(null)
  }

  function startSandbox() {
    if (payment === 'confirm' && claim.ready()) return sandbox.start(reviewed)
  }
  const canSandbox = !!order.cartCommand && !resumed && !customer.selected
  const sandboxControls: { sandbox?: SandboxPayment; startSandbox?: () => void } = {
    sandbox, startSandbox: canSandbox ? startSandbox : undefined,
  }
  return {
    ...sandboxControls, ...controls,
    payment, receipt, ...(paymentChoice && { paymentChoice }), pay: authorizedSubmission(payment, claim.ready, tender => submit(tender, review.reviewRef)), stockIssue, ...(customerIssue && { customerIssue }),
    confirm: (choice?: TenderChoice) => check(false, choice),
    cancel,
  }
}
