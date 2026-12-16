import { useEffect, useState } from 'react'
import type { Checkout } from '../../shared/contracts'
import type { HoldClaim } from '../../shared/holds'
import { ApiError, claimPayment, releasePayment } from '../api'
import { newId } from '../operation'

type Reservation = { input: HoldClaim; until: number; monotonic: number }

function remaining(reservation: Reservation) {
  return Math.min(reservation.until - Date.now(), reservation.monotonic - performance.now())
}

function release(input: HoldClaim) {
  // The server also expires abandoned reservations when a tab disconnects.
  void releasePayment(input).catch(() => undefined)
}

async function reserve(operationId: string): Promise<Reservation | undefined> {
  const input = { operationId, claimId: newId() }
  const start = Date.now()
  const monotonic = performance.now()
  try {
    const { seconds } = await claimPayment(input)
    // Subtract time already spent on the network and leave a margin to send payment.
    const windowMs = (seconds - 30) * 1000
    const result = { input, until: start + windowMs, monotonic: monotonic + windowMs }
    if (remaining(result) > 0) return result
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) throw error
    if (error instanceof ApiError && [400, 409, 503].includes(error.status)) return
    // A dropped response might have hidden a successful acquisition.
  }
  release(input)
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
    if (reservation) release(reservation.input)
    save(undefined)
  }
  function expire() {
    cancel()
    unavailable()
  }
  useExpiry(confirming ? reservation : undefined, expire)
  async function acquire() {
    const result = await reserve(order.operationId)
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
