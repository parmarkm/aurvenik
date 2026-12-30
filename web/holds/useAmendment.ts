import { useRef, useState } from 'react'
import type { Checkout } from '../../shared/contracts'
import { amendHoldSchema, holdKey, type AmendHold, type Held } from '../../shared/holds'
import { amendHold, ApiError } from '../api'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'

type Review = { command: AmendHold; before: number; label: string }
type Draft = { review?: Review; pending?: AmendHold; error?: string }

function recover(key: string): Draft | undefined {
  const stored = sessionStorage.getItem(key)
  if (!stored) return
  try {
    return { pending: amendHoldSchema.parse(JSON.parse(stored)) }
  } catch {
    sessionStorage.removeItem(key)
    return { error: 'Cannot read the last request. Check the saved kitchen ticket before continuing.' }
  }
}

function compare(held: Held, order: Checkout) {
  const saved = new Map(held.items.map(line => [line.productId, line.quantity]))
  const changed = order.items.filter(line => saved.has(line.productId) && saved.get(line.productId) !== line.quantity)
  const matching = order.service === held.service && order.items.length === saved.size
    && order.items.every(line => saved.has(line.productId))
  const item = changed[0]
  if (!item && !(held.revision && !matching)) return
  if (!item || !matching || changed.length !== 1) return { error: 'Change one existing quantity at a time. Restore other edits first.' }
  return { before: saved.get(item.productId)!, productId: item.productId, quantity: item.quantity }
}

function prepare(held: Held | undefined, change: ReturnType<typeof compare>, label?: string): Draft {
  if (!held || (label && holdKey(label) !== holdKey(held.label))) {
    return { error: 'Resume the matching held order first.' }
  }
  if (!change) return { error: 'Change the quantity of one existing item first.' }
  if ('error' in change) return { error: change.error }
  const command = amendHoldSchema.parse({
    operationId: newId(), orderId: held.operationId, expectedRevision: held.revision ?? 0,
    productId: change.productId, quantity: change.quantity,
  })
  return { review: { command, before: change.before, label: held.label } }
}

function failed(error: unknown, command: AmendHold, key: string): Draft {
  if (error instanceof ApiError && [400, 403, 409, 412, 422].includes(error.status)) {
    sessionStorage.removeItem(key)
    return { error: error.message }
  }
  return { pending: command, error: 'No confirmation received. Retry the same amendment before continuing.' }
}

function useSubmission(key: string, dialog: Draft | undefined, show: (value?: Draft) => void, accept: (saved: Held) => void) {
  const [busy, wait] = useState(false)
  const sending = useRef(false)
  async function confirm() {
    const command = dialog?.pending ?? dialog?.review?.command
    if (!command || sending.current) return
    sending.current = true
    wait(true)
    try {
      sessionStorage.setItem(key, JSON.stringify(command))
      const saved = await amendHold(command)
      sessionStorage.removeItem(key)
      accept(saved)
      show(undefined)
    } catch (error) {
      show(failed(error, command, key))
    } finally {
      sending.current = false
      wait(false)
    }
  }

  return { busy, confirm }
}

export function useAmendment(held: Held | undefined, order: Checkout, accept: (saved: Held) => void) {
  const key = staffStorageKey('aurvenik.pending.amendment.v1')
  const [dialog, show] = useState(() => recover(key))
  const change = held && compare(held, order)

  const { busy, confirm } = useSubmission(key, dialog, show, accept)
  return {
    changed: !!change, dialog, busy, confirm,
    close: () => show(undefined),
    review: (label?: string) => { if (!dialog && !busy) show(prepare(held, change, label)) },
  }
}
