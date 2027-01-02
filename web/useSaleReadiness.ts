import { useLayoutEffect, useRef, useState } from 'react'
import type { Checkout } from '../shared/contracts'
import type { Held } from '../shared/holds'
import type { SaleReadiness } from '../shared/readiness'
import { ApiError, checkBilling, getCarts, getHolds, getMenu, reviewSaleReadiness } from './api'
import type { Payment } from './useCheckoutSubmission'

type Controls = {
  order: Checkout
  resumed?: Held
  change: (state: Payment) => void
  explain: (message: string, memberIssue?: boolean) => void
  acquire: (ref?: string) => Promise<boolean>
}

async function isCurrent(order: Checkout, resumed?: Held) {
  if (resumed) return (await getHolds()).some(item => item.operationId === resumed.operationId && item.revision === resumed.revision)
  if (!order.cartCommand) return true
  const carts = await getCarts()
  return carts.some(cart => cart.orderId === order.operationId && cart.command === order.cartCommand)
}

const unavailable: SaleReadiness = { version: 1, status: 'unavailable', issues: [] }

async function inspect({ order, resumed }: Controls, member?: Checkout['member']) {
  if (!await isCurrent(order, resumed)) throw new ApiError(resumed
    ? 'This held order changed or closed. Review Held orders.'
    : 'This cart changed or closed on another device. Check Open carts and Sales before taking cash.', 409)
  const menu = await getMenu()
  if (menu.revision !== order.menuRevision) throw new ApiError('Review menu prices.', 412)
  const result = await reviewSaleReadiness(order, resumed ? resumed.revision ?? 0 : undefined)
  if (result.version !== 1 || !Array.isArray(result.issues)) return unavailable
  if (result.reviewRef !== undefined && !/^[a-f0-9]{64}$/.test(result.reviewRef)) return unavailable
  if (result.status === 'ready' && !result.issues.length) await checkBilling({ ...order, member, reviewRef: result.reviewRef })
  else if (result.status !== 'blocked') return unavailable
  return result
}

function failure(error: unknown, { change, explain }: Controls, show: (view: SaleReadiness) => void) {
  if (error instanceof ApiError) {
    if (error.status === 412) return change('stale')
    if (error.status === 409 || error.status === 422) {
      explain(error.message, error.memberIssue)
      return change(error.status === 422 ? 'stock-rejected' : 'rejected')
    }
  }
  show(unavailable)
}

function useReviewState() {
  const [view, show] = useState<SaleReadiness>()
  const [reviewRef, retain] = useState<string>()
  function clear() {
    show(undefined)
    retain(undefined)
  }

  return { view, show, reviewRef, retain, clear }
}

export function useSaleReadiness(controls: Controls) {
  const { order, resumed, acquire, change } = controls
  const { view, show, reviewRef, retain, clear } = useReviewState()
  const running = useRef(false)
  const current = useRef(order)
  useLayoutEffect(() => { current.current = order }, [order])
  async function check(preview: boolean, member?: Checkout['member']) {
    if (running.current) return
    running.current = true
    clear()
    change('checking')
    try {
      const result = await inspect(controls, member)
      if (current.current !== order) return change('stale')
      if (result.status !== 'ready' || preview) return show(result)
      if ((resumed || order.cartCommand) && !await acquire(result.reviewRef)) return change('unavailable')
      if (current.current !== order) return change('stale')
      retain(result.reviewRef)
      change('confirm')
    } catch (error) {
      failure(error, controls, show)
    } finally { running.current = false }
  }
  return { check, view, clear, reviewRef }
}
