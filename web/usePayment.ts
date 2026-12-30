import { useSandboxPayment, type SandboxPayment } from './upiSandbox/usePayment'
import { useState } from 'react'
import type { TenderAllocation } from '../shared/tender'
import type { TenderChoice } from '../shared/tenderPrompt'
import type { Checkout, Sale } from '../shared/contracts'
import type { Held } from '../shared/holds'
import { ApiError, checkBilling, getCarts, getHolds, getMenu } from './api'
import { useClaim } from './holds/useClaim'
import { pendingCashKey, useCheckoutSubmission, type Payment } from './useCheckoutSubmission'
import { cashPayload, useCashCustomer } from './customerOrder'

async function isCurrent(order: Checkout, resumed?: Held) {
  if (resumed) return (await getHolds()).some(item => item.operationId === resumed.operationId && item.revision === resumed.revision)
  if (!order.cartCommand) return true
  const carts = await getCarts()
  return carts.some(cart => cart.orderId === order.operationId && cart.command === order.cartCommand)
}

function confirmPrice(
  order: Checkout, change: (state: Payment) => void, acquire: () => Promise<boolean>,
  explain: (message: string) => void, choose: (choice?: TenderChoice) => void, resumed?: Held,
) {
  return async (choice?: TenderChoice) => {
    choose(choice)
    change('checking')
    try {
      if (!await isCurrent(order, resumed)) {
        explain(resumed ? 'This held order changed or closed. Review Held orders.' : 'This cart changed or closed on another device. Check Open carts and Sales before taking cash.')
        return change('rejected')
      }
      const [menu] = await Promise.all([getMenu(), checkBilling(order)])
      if (menu.revision !== order.menuRevision) return change('stale')
      if ((resumed || order.cartCommand) && !await acquire()) return change('unavailable')
      change('confirm')
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        explain(error.message)
        return change('stock-rejected')
      }
      change('stale')
    }
  }
}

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

  function complete(paid: Sale) {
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
    claim.cancel()
    if (payment === 'rejected') reset()
    if (payment === 'stock-rejected' && customerIssue) customer.forget()
    setPayment('editing')
    setReceipt(null)
  }

  function startSandbox() {
    if (payment === 'confirm' && claim.ready()) return sandbox.start(claim.payload)
  }
  const canSandbox = !!order.cartCommand && !resumed && !customer.selected
  const sandboxControls: { sandbox?: SandboxPayment; startSandbox?: () => void } = {
    sandbox, startSandbox: canSandbox ? startSandbox : undefined,
  }
  return {
    ...sandboxControls,
    payment, receipt, ...(paymentChoice && { paymentChoice }), pay: authorizedSubmission(payment, claim.ready, submit), stockIssue, ...(customerIssue && { customerIssue }),
    confirm: confirmPrice(order, setPayment, claim.acquire, explain, choose, resumed),
    cancel,
  }
}
