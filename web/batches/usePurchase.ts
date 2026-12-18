import { useRef, useState } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { purchaseSchema } from '../../shared/purchases'
import { ApiError, receivePurchase } from '../api'
import { staffStorageKey } from '../staff-storage'
import { purchaseDraft, type PurchaseBasis, type PurchaseDraft, type PurchaseHint, type PurchaseReview } from './purchaseDraft'

function pendingReceipt(key: string): PurchaseReview | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (typeof data?.name !== 'string' || (data.barcode !== undefined && typeof data.barcode !== 'string')) return
    return { name: data.name, barcode: data.barcode, input: purchaseSchema.parse(data.input) }
  } catch { return undefined }
}

// A disconnected device can safely replay exactly the receipt the operator confirmed.
async function receive(key: string, review: PurchaseReview) {
  sessionStorage.setItem(key, JSON.stringify(review))
  try {
    const plan = await receivePurchase(review.input)
    sessionStorage.removeItem(key)
    return plan
  } catch (error) {
    if (error instanceof ApiError && [400, 409].includes(error.status)) sessionStorage.removeItem(key)
    throw error
  }
}

function useReceipt(saved: (plan: BatchPlan) => void) {
  const key = staffStorageKey('aurvenik.purchase.pending.v1')
  const [pending, remember] = useState(() => pendingReceipt(key))
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function submit(review: PurchaseReview) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try { saved(await receive(key, pending ?? review)) }
    catch (cause) {
      warn(cause instanceof ApiError ? cause.message : 'Could not confirm this product receipt. Retry the same receipt.')
    } finally {
      remember(pendingReceipt(key))
      lock.current = false
      wait(false)
    }
  }
  return { pending, busy, error, submit, warn }
}

export function usePurchase(data: PurchaseBasis | undefined, saved: (plan: BatchPlan) => void, begin: () => void) {
  const [editor, edit] = useState<{ basis: PurchaseBasis; initial: PurchaseDraft }>()
  const receipt = useReceipt(plan => { edit(undefined); saved(plan) })
  function open(hint: PurchaseHint = {}) {
    if (!data || receipt.busy || receipt.pending) return
    const initial = purchaseDraft(hint, data.menu)
    if (!initial) return 'Use the full name of one active item marked Bought for resale.'
    begin()
    receipt.warn('')
    edit({ basis: data, initial })
  }
  function close() {
    receipt.warn('')
    edit(undefined)
  }
  return { ...receipt, open, close, editor }
}

export type PurchaseState = ReturnType<typeof usePurchase>
