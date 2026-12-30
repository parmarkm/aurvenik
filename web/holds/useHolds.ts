import { cartPrompt, mentionsCartPrompt, type CartPrompt } from '../../shared/cartPrompt'
import { cancellationPrompt, counterPrompt, mentionsCancellation } from '../../shared/counterPrompt'
import { useEffect, useRef, useState } from 'react'
import { holdKey, type Held } from '../../shared/holds'
import { ApiError, getHolds, getMenu, reviewHold } from '../api'
import { commitHold, pendingHold } from './pending'
import type { Order } from '../order'

export type Selection = { action: 'resume' | 'discard' | 'ticket'; held: Held }

function useInbox() {
  const [entries, list] = useState<Held[]>()
  const [error, warn] = useState('')
  useEffect(() => {
    void getHolds().then(list).catch(() => warn('Could not load held orders. Close and try again.'))
  }, [])
  return { entries, error, warn }
}

type Suggest = (action: 'hold' | 'resume' | 'discard' | 'ticket', label: string) => void

function useLocalCarts(change: (text: string) => void, warn: (message: string) => void) {
  const [carts, openCarts] = useState<CartPrompt>()
  function local(instructions: string) {
    const cart = cartPrompt(instructions)
    if (!cart && !mentionsCartPrompt(instructions) && counterPrompt(instructions)?.action !== 'list') return false
    change('')
    if (cart) openCarts(cart)
    else if (mentionsCartPrompt(instructions)) warn('Use the eight characters shown under Open carts.')
    return true
  }
  return { carts, openCarts, local }
}

type Lookup = (key: string) => void

async function resolveSuggestion(text: string, suggest: Suggest, lookup: Lookup, current: () => boolean) {
  const intent = cancellationPrompt(text)
  if (intent?.key) return lookup(intent.key)
  if (intent?.label) return suggest('discard', intent.label)
  if (mentionsCancellation(text)) throw new ApiError('Choose one saved order or enter one KOT number.', 400)
  const result = await reviewHold(text)
  if (result.action === 'discard') throw new ApiError('Choose the saved order to cancel.', 400)
  if (current()) suggest(result.action, result.label)
}

function useSuggestion(suggest: Suggest, lookup: Lookup) {
  const [value, write] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const current = useRef(0)
  function change(text: string) {
    current.current++
    write(text)
    wait(false)
    warn('')
  }
  const { local, carts, openCarts } = useLocalCarts(change, warn)
  async function submit(instructions: string) {
    const id = ++current.current
    if (local(instructions)) return
    wait(true)
    try {
      await resolveSuggestion(instructions, suggest, lookup, () => id === current.current)
    } catch (e) {
      if (id === current.current) warn(e instanceof ApiError ? e.message : 'AI unavailable. Select manually.')
    } finally { if (id === current.current) wait(false) }
  }
  return { value, busy, error, change, submit, carts, openCarts }
}

function uniqueOrder(entries: Held[] | undefined, name: string) {
  const matches = entries?.filter(item => holdKey(item.label) === holdKey(name))
  if (matches && matches.length > 1) throw new ApiError('Choose one saved order from the list.', 400)
  if (!matches?.[0]) throw new ApiError('No held order matches that name.', 400)
  return matches[0]
}

function usePick(entries: Held[] | undefined, order: Order, lookup: Lookup) {
  const [label, edit] = useState('')
  const [selected, select] = useState<Selection>()
  const canHold = order.count > 0 && !order.unavailable && !order.resumed
  const canResume = !order.count && !order.resumed
  function suggest(action: 'hold' | 'resume' | 'discard' | 'ticket', name: string) {
    if (action === 'hold') {
      if (!canHold) throw new ApiError('First add available items to a new order.', 400)
      edit(name)
      return
    }
    if (action === 'resume' && !canResume) throw new ApiError('Finish or hold the current order first.', 400)
    select({ action, held: uniqueOrder(entries, name) })
  }
  const prompt = useSuggestion(suggest, lookup)
  function manual(selection?: Selection) {
    prompt.change('')
    select(selection)
  }
  const change = (text: string) => { manual(); edit(text) }
  return { selected, canHold, canResume, prompt, manual, label, change }
}

async function act(order: Order, selection: Selection) {
  const { action, held } = selection
  if (action !== 'resume') return
  const active = await getHolds()
  if (!active.some(entry => entry.operationId === held.operationId && entry.revision === held.revision)) {
    throw new ApiError('This hold changed or closed. Check sales before starting another order.', 409)
  }
  const prices = await getMenu()
  if (prices.revision !== order.menu.data.revision) {
    order.menu.update(prices)
    throw new ApiError('Menu changed. Check the updated prices and resume again.', 409)
  }
  order.resume(held)
}

export function useHolds(order: Order, close: () => void, lookup: Lookup = () => {}) {
  const { entries, error, warn } = useInbox()
  const pick = usePick(entries, order, lookup)
  const [pending, remember] = useState(pendingHold)
  const [busy, wait] = useState(false)
  async function confirm() {
    if (busy) return
    wait(true)
    warn('')
    pick.prompt.change('')
    try {
      if (pick.selected) await act(order, pick.selected)
      else await commitHold(order, pick.label)
      close()
    } catch (e) {
      remember(pendingHold())
      warn(e instanceof ApiError ? e.message : 'Could not confirm the result. Retry or check Held orders.')
    } finally { wait(false) }
  }
  return { ...pick, entries, error, busy, pending, confirm }
}

export type Holds = ReturnType<typeof useHolds>
