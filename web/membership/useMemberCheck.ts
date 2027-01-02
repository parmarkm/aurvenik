import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Checkout } from '../../shared/contracts'
import { privacyNotice } from '../../shared/customers'
import type { Held } from '../../shared/holds'
import { staffStorageKey } from '../staff-storage'
import { useMemberQuote } from './useMemberQuote'
import type { MemberDiscountResult } from '../../shared/memberDiscount'
import type { MemberRequest, MemberResult } from '../../shared/membership'
import { ApiError, reviewCounterMember } from '../api'
import { usePermission, useStaff } from '../StaffGate'

export type Lookup = Extract<MemberRequest, { action: 'find' }>['lookup']
type Card = Extract<MemberResult, { maskedCard: string }>
type View = {
  visible: boolean; busy?: boolean; error?: string; card?: Card; lookup?: Lookup
  selected?: boolean; beforeItems?: boolean; reviewing?: boolean; checked?: Basket
}
type Basket = MemberRequest['basket']
type Quote = ReturnType<typeof useMemberQuote>['quote']

export type MemberCheck = {
  view: View & { discount?: Quote }
  allowed: boolean
  enabled: boolean
  open: () => void
  submit: (lookup?: Lookup) => Promise<void>
  close: () => void
  discount?: () => Promise<void>
  regular?: () => void
  invalidate?: () => void
  eligible?: boolean
  charge?: Checkout['member']
  result?: MemberDiscountResult
  issue?: string
  blocked?: boolean
  customerLinked?: boolean
}

const reasons = {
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
    return { visible: true, card, selected: true, checked: input.basket, beforeItems: !input.basket.items.length }
  }
  throw new Error()
}

function invalidated(view: View): View {
  return view.selected ? { visible: view.visible, selected: true, error: reasons.changed } : { visible: false }
}

function usePanel(order: Checkout, held: Held | undefined, allowed: boolean) {
  const key = staffStorageKey('aurvenik.cart.recheck.v1')
  const [view, set] = useState<View>(() => ({
    visible: false, selected: sessionStorage.getItem(key) === order.operationId,
  }))
  const sequence = useRef(0)
  const previous = useRef(order)
  // Remember only which interrupted order needs a fresh decision. No member
  // identity, review, price or authority can be recovered from the marker.
  useLayoutEffect(() => {
    if (order.operationId !== previous.current.operationId) return
    if (view.selected && !held && order.items.length) sessionStorage.setItem(key, order.operationId)
    else sessionStorage.removeItem(key)
  }, [key, order, held, view.selected])
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = order
    set(current => {
      if (!allowed || order.operationId !== old.operationId) return { visible: false }
      if (current.beforeItems && !held && order.service === old.service && order.menuRevision === old.menuRevision &&
          !(old.items.length && !order.items.length) && !current.busy) return current
      return invalidated(current)
    })
    return () => { sequence.current++ }
  }, [order, held, allowed])
  useLayoutEffect(() => {
    if (!view.card) return
    const timer = window.setTimeout(() => {
      sequence.current++
      set(old => ({ ...invalidated(old), visible: old.visible, error: reasons.changed }))
    }, view.card.seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [view.card])
  function close() {
    sequence.current++
    const keep = !view.busy && !view.error && view.card?.status === 'verified'
    set({ ...(keep ? view : invalidated(view)), visible: false, reviewing: false })
  }
  return { view, set, sequence, close }
}

type Panel = ReturnType<typeof usePanel>

function checkMember({ view, set, sequence }: Panel, basket: Basket, enabled: boolean) {
  return async (lookup?: Lookup) => {
    if (!enabled || view.busy) return
    const current = ++sequence.current
    set({ ...view, busy: true, error: undefined })
    try {
      const input = command(basket, view, lookup)
      const result = await nextView(input)
      if (sequence.current === current) {
        const selected = input.action !== 'end' || result.visible ? view.selected : false
        set({ selected, ...result })
      }
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Could not check membership. Please try again.'
      if (sequence.current !== current) return
      if (error instanceof ApiError && error.status < 500) set({ visible: true, selected: view.selected, error: message })
      else if (view.card?.status === 'verified') set({ visible: true, selected: true, error: message })
      else set({ ...view, busy: false, error: message })
    }
  }
}

function validScope(view: View, basket: Basket) {
  const prior = view.checked
  if (!prior || !view.beforeItems) return prior === basket
  return basket.holdRevision === undefined && prior.operationId === basket.operationId && prior.service === basket.service &&
    prior.menuRevision === basket.menuRevision
}

export function useMemberCheck(order: Checkout, held: Held | undefined, editable: boolean, customerLinked = false): MemberCheck {
  const { scope } = useStaff()
  const allowed = usePermission('counter') && !scope?.blocked
  const enabled = allowed && editable && !customerLinked
  const panel = usePanel(order, held, allowed)
  const { view, set } = panel
  const basket = useMemo(() => currentBasket(order, held), [order, held])
  const submit = checkMember(panel, basket, enabled)
  const verified = allowed && validScope(view, basket) && view.card?.status === 'verified' ? view.card : undefined
  const eligible = verified && verified.details?.checkout !== false && !!basket.items.length
  const request = useMemo(() => eligible ? { basket, reviewRef: verified.reviewRef } : undefined, [basket, eligible, verified])
  const { quote, refresh, cancel, invalidate } = useMemberQuote(request)
  const result = request && quote?.result
  const charge = result && { reviewRef: request.reviewRef, quoteRef: result.quoteRef, holdRevision: basket.holdRevision }
  const open = () => { if (enabled) set({ ...view, visible: true }) }
  async function discount() {
    if (!enabled || view.busy) return
    if (!request) return open()
    set({ ...view, visible: true, reviewing: true })
    if (view.reviewing || quote?.error) await refresh()
  }
  function close() {
    if (view.reviewing) cancel()
    panel.close()
  }
  function regular() {
    if (!enabled) return
    if (verified) return void submit()
    panel.sequence.current++
    set({ visible: false })
  }
  return {
    view: { ...view, discount: view.reviewing ? quote : undefined },
    allowed, enabled, open, submit, close, regular, discount, eligible, charge, invalidate,
    result, issue: quote?.error, blocked: !!view.selected && !charge, customerLinked,
  }
}
