import { holdInputSchema, holdLabelSchema, type HoldInput } from '../../shared/holds'
import { ApiError, saveHold } from '../api'
import type { Order } from '../order'

const key = 'aurvenik.pending.hold.v1'

export function pendingHold() {
  const stored = sessionStorage.getItem(key)
  if (stored) return holdInputSchema.parse(JSON.parse(stored))
}

export function heldDraft() {
  const pending = pendingHold()
  if (!pending) return
  const { operationId, menuRevision, items, service } = pending
  return { operationId, menuRevision, items, service }
}

function prepare(order: Order, label: string): HoldInput {
  const parsed = holdLabelSchema.safeParse(label)
  if (!parsed.success) throw new ApiError('Use an order label of 1 to 40 characters.', 400)
  return holdInputSchema.parse({ ...order.draft, label: parsed.data, menuRevision: order.menu.data.revision })
}

// A hold and its eventual sale share an ID. Never return that ID to an
// editable basket while the outcome of the hold request is unknown.
export async function commitHold(order: Order, label: string) {
  const input = pendingHold() ?? prepare(order, label)
  sessionStorage.setItem(key, JSON.stringify(input))
  try {
    await saveHold(input)
  } catch (err) {
    if (err instanceof ApiError && [400, 409].includes(err.status)) sessionStorage.removeItem(key)
    throw err
  }
  sessionStorage.removeItem(key)
  order.release()
}
