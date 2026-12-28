import { useRef, useState } from 'react'
import { BasketError, type Basket } from '../shared/basket'
import type { Checkout } from '../shared/contracts'
import { mentionsTenderPrompt, tenderPrompt, type TenderChoice } from '../shared/tenderPrompt'
import { counterPrompt } from '../shared/counterPrompt'
import { reviewOrder, ApiError } from './api'
import { batchPreview } from './counterScan'
import { canClear, type Panel } from './CounterReview'
import type { Order } from './order'

type Suggestion = { target?: Basket; batch?: number; panel?: Panel; choice?: TenderChoice; error?: string }
type Review = Suggestion & { base: Checkout }

function reviewStatus(pending: Review | undefined, base: Checkout) {
  if (pending && pending.base !== base) return { error: 'The order changed. Review your instructions again.', busy: false }
  return { ...pending, busy: !!pending && !pending.target && !pending.panel && !pending.error }
}

function localReview(order: Order, instructions: string): Suggestion | undefined {
  const choice = tenderPrompt(instructions)
  const prompt = choice ? { task: 'order', action: 'cash' } as const : counterPrompt(instructions)
  if (!prompt) {
    if (mentionsTenderPrompt(instructions)) throw new BasketError('Try “Review UPI checkout” or “Review split checkout”.')
    if (/\bp\d+\b/i.test(instructions)) throw new BasketError('Use one exact batch barcode. Try “Add barcode P000001”.')
    return
  }
  if (order.stockBusy || order.payment !== 'editing') throw new BasketError('Finish the pending order update first.')
  if (prompt.action === 'return' && !order.resumed) throw new BasketError('Resume a held order first.')
  if (prompt.action === 'clear' && !canClear(order)) throw new BasketError('Choose an editable order with items to clear.')
  if (prompt.action === 'scan') {
    if (order.heldStock) throw new BasketError('Return this order to Held orders or finish checkout first.')
    return batchPreview(order, prompt.batch)
  }
  return { panel: prompt.action, ...(choice && { choice }) }
}

async function suggest(order: Order, instructions: string): Promise<Suggestion> {
  const action = localReview(order, instructions)
  if (action) return action
  const { items, service } = order.draft
  return { target: await reviewOrder(instructions, { items, service }, order.menu.data.revision) }
}

export function useOrderReview(order: Order) {
  const [text, write] = useState('')
  const [pending, set] = useState<Review>()
  const request = useRef(0)
  function edit(value: string) {
    request.current++
    write(value)
    set(undefined)
  }
  async function submit(instructions: string) {
    const id = ++request.current
    const base = order.draft
    set({ base })
    try {
      const result = await suggest(order, instructions)
      if (id === request.current) set({ base, ...result })
    } catch (e) {
      const error = e instanceof ApiError || e instanceof BasketError ? e.message : 'AI didn’t respond. Use the menu or try again.'
      if (id === request.current) set({ base, error })
    }
  }
  return { text, edit, submit, ...reviewStatus(pending, order.draft) }
}
