import { useRef, useState } from 'react'
import type { Checkout } from '../shared/contracts'
import type { RecoverableCart } from '../shared/carts'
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

function useCartCache(setOrder: (order: Checkout) => void, refresh: () => void) {
  const key = staffStorageKey(storageName)
  const [recovery, remember] = useState(readRecovery)
  function persist(next: Recovery) {
    sessionStorage.setItem(key, JSON.stringify(next))
    remember(next)
  }
  function accept(saved: Saved) {
    if (saved.order.items.length) {
      persist({ saved })
      setOrder(saved.order)
    } else {
      const { service, menuRevision } = saved.order
      persist({})
      setOrder({ service, menuRevision, operationId: newId(), items: [] })
    }
    refresh()
  }
  function recover(cart: RecoverableCart, menuRevision: number) {
    const { orderId: operationId, service, items, command, allocation } = cart
    accept({ order: { operationId, items, service, cartCommand: command, menuRevision }, command, allocation })
  }
  return { recovery, persist, accept, recover }
}

type Cache = ReturnType<typeof useCartCache>

function handleFailure(err: unknown, cache: Cache, refresh: () => void, reset: () => void) {
  if (!(err instanceof ApiError)) return 'Could not confirm the reservation. Retry before changing the order.'
  if (err.status === 409 && err.message.startsWith('This cart')) {
    cache.persist({})
    reset()
  } else if ([400, 403, 409, 422].includes(err.status)) {
    cache.persist({ saved: cache.recovery.saved })
    refresh()
  }
  return err.message
}

function useSaveCart(cache: Cache, refresh: () => void, reset: () => void) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function send(pending: Pending) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      cache.persist({ ...cache.recovery, pending })
      const result = await reserveStock(pending.change)
      const order = pending.change.service ? { ...pending.target, cartCommand: result.command } : pending.target
      cache.accept({ order, ...result })
    } catch (err) {
      warn(handleFailure(err, cache, refresh, reset))
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { send, busy, error, warn }
}

export function useStockReservation(setOrder: (order: Checkout) => void, refresh: () => void, reset: () => void) {
  const cache = useCartCache(setOrder, refresh)
  const { pending, saved } = cache.recovery
  const { send, busy, error, warn } = useSaveCart(cache, refresh, reset)
  function apply(target: Checkout, scan?: number) {
    if (pending || busy) return
    const previous = saved?.order.operationId === target.operationId ? saved.command : undefined
    const change = { orderId: target.operationId, command: newId(), previous, items: target.items, service: target.service, scan }
    void send({ target, change })
  }
  function recover(cart: RecoverableCart, menuRevision: number) {
    warn('')
    cache.recover(cart, menuRevision)
  }
  return { apply, recover, busy, pending, error, allocation: saved?.allocation ?? [], retry: () => pending && send(pending) }
}
