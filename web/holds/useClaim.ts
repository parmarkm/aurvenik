import { useEffect, useState } from 'react'
import type { CartClaim } from '../../shared/carts'
import type { Checkout } from '../../shared/contracts'
import type { HoldClaim } from '../../shared/holds'
import { ApiError, claimPayment, releasePayment } from '../api'
import { newId } from '../operation'
import { staffContext } from '../staff-storage'

type Reservation = { input: HoldClaim | CartClaim; until: number; monotonic: number; context?: string }

function remaining(reservation: Reservation) {
  return Math.min(reservation.until - Date.now(), reservation.monotonic - performance.now())
}

function release(input: HoldClaim | CartClaim, context?: string) {
  // The server also expires abandoned reservations when a tab disconnects.
  if (context !== staffContext()) return
  void releasePayment(input).catch(() => undefined)
}

export async function reserve(order: Checkout): Promise<Reservation | undefined> {
  const { operationId, cartCommand, menuRevision = 0 } = order
  const context = staffContext()
  const claimId = newId()
  const input = cartCommand ? { ...order, claimId, cartCommand, menuRevision } : {
    operationId, claimId, reviewRef: order.reviewRef, reviewed: { service: order.service, items: order.items, menuRevision },
  }
  const start = Date.now()
  const monotonic = performance.now()
  try {
    const { seconds } = await claimPayment(input)
    // Subtract time already spent on the network and leave a margin to send payment.
    const windowMs = (seconds - 30) * 1000
    const result = { input, context, until: start + windowMs, monotonic: monotonic + windowMs }
    if (remaining(result) > 0) return result
  } catch (error) {
    if (error instanceof ApiError && [412, 422].includes(error.status)) throw error
    if (error instanceof ApiError && [400, 401, 403, 409, 503].includes(error.status)) return
    // A dropped response might have hidden a successful acquisition.
  }
  release(input, context)
}

function useExpiry(active: Reservation | undefined, expire: () => void) {
  useEffect(() => {
    if (!active) return
    function check() {
      if (active && remaining(active) <= 0) expire()
    }
    const timer = window.setTimeout(check, Math.max(0, remaining(active)) + 1)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [active, expire])
}

export function useClaim(order: Checkout, confirming: boolean, unavailable: () => void) {
  const [reservation, save] = useState<Reservation>()
  function cancel() {
    if (reservation) release(reservation.input, reservation.context)
    save(undefined)
  }
  function expire() {
    cancel()
    unavailable()
  }
  useExpiry(confirming ? reservation : undefined, expire)
  async function acquire(reviewRef?: string) {
    const result = await reserve({ ...order, reviewRef })
    save(result)
    return !!result
  }
  function ready() {
    if (!reservation || remaining(reservation) > 0) return true
    expire()
    return false
  }
  const payload = reservation ? { ...order, claimId: reservation.input.claimId } : order
  return { payload, acquire, cancel, ready, clear: () => save(undefined) }
}
