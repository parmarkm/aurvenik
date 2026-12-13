import { useRef, useState } from 'react'
import type { Checkout } from '../shared/contracts'
import type { BatchAllocation, StockChange } from '../shared/stock'
import { ApiError, reserveStock } from './api'
import { newId } from './operation'
import { staffStorageKey } from './staff-storage'

type Saved = { order: Checkout; command: string; allocation?: BatchAllocation[] }
type Pending = { target: Checkout; change: StockChange }
type Recovery = { saved?: Saved; pending?: Pending }
const storageName = 'aurvenik.stock.cart.v1'

function readRecovery(): Recovery {
  try { return JSON.parse(sessionStorage.getItem(staffStorageKey(storageName)) ?? '{}') as Recovery }
  catch { return {} }
}

export function reservedCart() {
  return readRecovery().saved?.order
}

export function forgetStockCart() {
  sessionStorage.removeItem(staffStorageKey(storageName))
}

export function useStockReservation(setOrder: (order: Checkout) => void, refresh: () => void) {
  const key = staffStorageKey(storageName)
  const ref = useRef(false)
  const [recovery, remember] = useState(readRecovery)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  function persist(next: Recovery) {
    sessionStorage.setItem(key, JSON.stringify(next))
    remember(next)
  }
  async function send(pending: Pending) {
    if (ref.current) return
    ref.current = true
    wait(true)
    warn('')
    try {
      persist({ ...recovery, pending })
      const result = await reserveStock(pending.change)
      persist({ saved: { order: pending.target, command: result.command, allocation: result.allocation } })
      setOrder(pending.target)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        persist({ saved: recovery.saved })
        refresh()
      }
      warn(err instanceof ApiError ? err.message : 'Could not confirm the reservation. Retry before changing the order.')
    } finally {
      ref.current = false
      wait(false)
    }
  }
  function apply(target: Checkout, scan?: number) {
    if (recovery.pending || ref.current) return
    const previous = recovery.saved?.order.operationId === target.operationId ? recovery.saved.command : undefined
    void send({ target, change: { orderId: target.operationId, command: newId(), previous, items: target.items, scan } })
  }
  const pending = recovery.pending
  return { apply, busy, pending, error, allocation: recovery.saved?.allocation ?? [], retry: () => pending && send(pending) }
}
