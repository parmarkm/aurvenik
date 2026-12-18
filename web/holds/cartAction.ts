import { useRef, useState } from 'react'
import { recoverCartSchema, releaseCartSchema, type RecoverCart, type ReleaseCart } from '../../shared/carts'
import { ApiError, recoverCart, releaseCart } from '../api'
import { newId } from '../operation'
import type { Order } from '../order'
import { staffStorageKey } from '../staff-storage'
import type { CartChoice } from './cartList'

export type CartControl = { order: Order; close: () => void; onBusy?: (busy: boolean) => void }
type Attempt = RecoverCart | ReleaseCart

function unconfirmed(key: string, { cart, action }: CartChoice) {
  try {
    const schema = action === 'release' ? releaseCartSchema : recoverCartSchema
    const input = schema.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null'))
    if (input.orderId === cart.orderId && (cart.command === input.previous || cart.command === input.command)) return input
  } catch { return undefined }
}

function prepare({ cart, action }: CartChoice, reason: string): Attempt {
  const input = { orderId: cart.orderId, previous: cart.command, command: newId() }
  return action === 'release' ? { ...input, reason: reason.trim() } : input
}

async function apply(order: Order, input: Attempt) {
  if ('reason' in input) {
    await releaseCart(input)
    if (input.orderId === order.operationId) order.resetCart()
    order.menu.refreshStock()
    return
  }
  order.recover(await recoverCart(input))
}

function useAttempt(choice: CartChoice) {
  const key = staffStorageKey('aurvenik.cart.' + choice.action + '.pending.v1')
  const [pending, setPending] = useState<Attempt | undefined>(() => unconfirmed(key, choice))
  const [error, warn] = useState('')
  const [stale, block] = useState(false)
  function remember(input?: Attempt) {
    if (input) sessionStorage.setItem(key, JSON.stringify(input))
    else sessionStorage.removeItem(key)
    setPending(input)
  }
  function failed(e: unknown) {
    if (e instanceof ApiError && e.status < 500) {
      remember()
      block(true)
      warn(e.message + ' Refresh open carts before trying again.')
    } else warn('We could not confirm the result. Retry the same request.')
  }
  return { pending, remember, error, warn, stale, failed }
}

export function useCartAction({ order, close, onBusy }: CartControl, choice: CartChoice) {
  const { pending, remember, error, warn, stale, failed } = useAttempt(choice)
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [reason, edit] = useState(pending && 'reason' in pending ? pending.reason : '')
  const [checked, check] = useState(!!pending)
  async function submit() {
    if (lock.current || stale) return
    const input = pending ?? prepare(choice, reason)
    lock.current = true
    wait(true)
    onBusy?.(true)
    warn('')
    try {
      remember(input)
      await apply(order, input)
      remember()
      close()
    } catch (e) { failed(e) }
    finally { lock.current = false; wait(false); onBusy?.(false) }
  }
  return { busy, pending, error, stale, reason, edit, checked, check, submit }
}
