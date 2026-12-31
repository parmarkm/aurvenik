import { useLayoutEffect, useRef, useState } from 'react'
import type { Checkout } from '../../shared/contracts'
import { privacyNotice } from '../../shared/customers'
import type { Held } from '../../shared/holds'
import type { MemberDiscountRequest, MemberDiscountResult } from '../../shared/memberDiscount'
import type { MemberRequest, MemberResult } from '../../shared/membership'
import { ApiError, reviewCounterMember, reviewMemberDiscount } from '../api'
import { usePermission, useStaff } from '../StaffGate'

export type Lookup = Extract<MemberRequest, { action: 'find' }>['lookup']
type Card = Extract<MemberResult, { maskedCard: string }>
type DiscountView = { result?: MemberDiscountResult; error?: string; previousQuote?: string }
type View = { visible: boolean; busy?: boolean; error?: string; card?: Card; lookup?: Lookup; discount?: DiscountView }
type Basket = MemberRequest['basket']

const reasons = {
  expired: 'This discount review expired. Check the current amount again.',
  offline: 'Member records are unavailable. Try again later or continue at the regular price.',
  unconfirmed: 'Could not confirm a unique active membership. Check the details with the presenter.',
  changed: 'The check expired or details changed. Ask permission and start again.',
  occupied: 'A member is already verified on this basket. End that check first or wait for it to expire.',
}

function currentBasket(order: Checkout, held?: Held): Basket {
  const { operationId, service, items, menuRevision = 0, cartCommand } = order
  const holdRevision = held ? held.revision ?? 0 : undefined
  return { operationId, service, items, menuRevision, cartCommand, holdRevision }
}

function command(basket: Basket, view: View, lookup?: Lookup): MemberRequest {
  if (view.card && view.lookup) {
    return { action: 'verify', ...privacyNotice, consent: true, matched: true,
      reviewRef: view.card.reviewRef, basket, lookup: view.lookup }
  }
  if (view.card) return { action: 'end', basket, reviewRef: view.card.reviewRef }
  if (!lookup) throw new Error()
  return { action: 'find', ...privacyNotice, consent: true, basket, lookup }
}

async function nextView(input: MemberRequest): Promise<View> {
  const started = Date.now()
  const result = await reviewCounterMember(input)
  if (result.status === 'unavailable') return { visible: true, error: reasons[result.reason] }
  if (input.action === 'end' && result.status === 'ended') return { visible: false }
  if (result.status === 'ended') throw new Error()
  const seconds = result.seconds - Math.ceil((Date.now() - started) / 1000)
  if (seconds <= 0) return { visible: true, error: reasons.changed }
  const card = { ...result, seconds }
  if (input.action === 'find' && result.status === 'match') return { visible: true, card, lookup: input.lookup }
  if (input.action === 'verify' && result.status === 'verified' && input.reviewRef === result.reviewRef) {
    return { visible: true, card }
  }
  throw new Error()
}

async function readDiscount(input: MemberDiscountRequest): Promise<DiscountView> {
  const started = Date.now()
  try {
    const result = await reviewMemberDiscount(input)
    const seconds = result.seconds - (Date.now() - started) / 1000
    if (seconds <= 0) return { error: reasons.expired }
    return { result: { ...result, seconds } }
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message }
    return { error: 'Could not check the discount. Please try again.', previousQuote: input.previousQuote }
  }
}

function usePanel(order: Checkout, held: Held | undefined, enabled: boolean) {
  const [view, set] = useState<View>({ visible: false })
  const sequence = useRef(0)
  useLayoutEffect(() => {
    set({ visible: false })
    return () => { sequence.current++ }
  }, [order, held, enabled])
  useLayoutEffect(() => {
    if (!view.card) return
    const timer = window.setTimeout(() => {
      sequence.current++
      set(old => old.visible ? { visible: true, error: reasons.changed } : { visible: false })
    }, view.card.seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [view.card])
  function close() {
    sequence.current++
    // An interrupted End check can already have succeeded on the counter.
    const keep = !view.busy && !view.error && view.card?.status === 'verified'
    set({ visible: false, card: keep ? view.card : undefined })
  }
  return { view, set, sequence, close }
}

type Panel = ReturnType<typeof usePanel>

function useDiscount({ view, set, sequence }: Panel, basket: Basket, enabled: boolean) {
  const result = view.discount?.result
  useLayoutEffect(() => {
    if (!result) return
    const timer = window.setTimeout(() => {
      set(old => old.discount?.result === result ? { ...old, discount: { error: reasons.expired } } : old)
    }, result.seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [result, set])
  return async () => {
    if (!enabled || view.busy) return
    if (view.card?.status !== 'verified') return set({ ...view, visible: true })
    const current = ++sequence.current
    const next = { visible: true, card: view.card }
    const previousQuote = result?.quoteRef ?? view.discount?.previousQuote
    set({ ...next, discount: {} })
    const discount = await readDiscount({ basket, reviewRef: view.card.reviewRef, previousQuote })
    if (sequence.current === current) set({ ...next, discount })
  }
}

function checkMember({ view, set, sequence }: Panel, basket: Basket, enabled: boolean) {
  return async (lookup?: Lookup) => {
    if (!enabled || view.busy) return
    const current = ++sequence.current
    set({ ...view, busy: true, error: undefined })
    try {
      const input = command(basket, view, lookup)
      const result = await nextView(input)
      if (sequence.current === current) set(result)
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Could not check membership. Please try again.'
      if (sequence.current !== current) return
      if (error instanceof ApiError && error.status < 500) set({ visible: true, error: message })
      else set({ ...view, busy: false, error: message })
    }
  }
}

export function useMemberCheck(order: Checkout, held: Held | undefined, editable: boolean) {
  const { scope } = useStaff()
  const allowed = usePermission('counter') && !scope?.blocked
  const enabled = allowed && editable
  const panel = usePanel(order, held, enabled)
  const { view, set, close } = panel
  const basket = currentBasket(order, held)
  const submit = checkMember(panel, basket, enabled)
  const extension: { discount?: () => Promise<void> } = { discount: useDiscount(panel, basket, enabled) }
  const open = () => { if (enabled) set({ ...view, visible: true }) }
  return { view, allowed, enabled, open, submit, close, ...extension }
}

export type MemberCheck = ReturnType<typeof useMemberCheck>
