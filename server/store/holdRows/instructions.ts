import type { Held } from '../../../shared/holds'
import type { KitchenStatus } from '../../../shared/kitchen/progress'

export type Instructions = Pick<KitchenStatus, 'createdAt' | 'lines' | 'service' | 'revision' | 'changedAtPayment'>
type Source = { held: Held | null; ticketLines: Instructions['lines'] | null }
type FinalOrder = { service: Held['service']; lines: (Held['items'][number] & { name: string })[] }

export function currentInstructions({ held, ticketLines }: Source): Instructions | undefined {
  if (!held || !ticketLines?.length || ticketLines.length !== held.items.length) return
  // A saved amendment can only change one quantity. Names and positions are frozen at hold.
  const lines = ticketLines.map(({ name }, index) => ({ name, quantity: held.items[index].quantity }))
  return { createdAt: held.createdAt, service: held.service, revision: held.revision ?? 0, lines }
}

export function paidInstructions(source: Source, paid: FinalOrder) {
  const current = currentInstructions(source)
  if (!current || !source.held) return
  const expected = new Map(source.held.items.map(item => [item.productId, item.quantity]))
  const unchanged = current.service === paid.service && expected.size === paid.lines.length &&
    paid.lines.every(item => expected.get(item.productId) === item.quantity)
  if (unchanged) return current
  // A resumed basket may legitimately differ. Never carry readiness onto replacement goods.
  const lines = paid.lines.map(({ name, quantity }) => ({ name, quantity }))
  return { ...current, service: paid.service, revision: current.revision + 1, changedAtPayment: true, lines }
}
