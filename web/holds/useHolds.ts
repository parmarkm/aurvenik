import { cartPrompt, mentionsCartPrompt, type CartPrompt } from '../../shared/cartPrompt'
import { counterPrompt } from '../../shared/counterPrompt'
import { useEffect, useRef, useState } from 'react'
import { holdKey, type Held } from '../../shared/holds'
import { ApiError, getHolds, getMenu, discardHold, reviewHold } from '../api'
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

function useSuggestion(suggest: Suggest) {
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
      const result = await reviewHold(instructions)
      if (id === current.current) suggest(result.action, result.label)
    } catch (e) {
      if (id === current.current) warn(e instanceof ApiError ? e.message : 'AI unavailable. Select manually.')
    } finally { if (id === current.current) wait(false) }
  }
  return { value, busy, error, change, submit, carts, openCarts }
}

function usePick(entries: Held[] | undefined, order: Order) {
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
    const held = entries?.find(item => holdKey(item.label) === holdKey(name))
    if (!held) throw new ApiError('No held order matches that name.', 400)
    select({ action, held })
  }
  const prompt = useSuggestion(suggest)
  function manual(selection?: Selection) {
    prompt.change('')
    select(selection)
  }
  const change = (text: string) => { manual(); edit(text) }
  return { selected, canHold, canResume, prompt, manual, label, change }
}

async function act(order: Order, selection: Selection) {
  const { action, held } = selection
  if (action === 'ticket') return
  if (action === 'discard') {
    await discardHold(held.operationId)
    if (order.operationId === held.operationId) order.release()
    return
  }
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

export function useHolds(order: Order, close: () => void) {
  const { entries, error, warn } = useInbox()
  const pick = usePick(entries, order)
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
