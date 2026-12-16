import type { BatchAllocation } from '../../shared/stock'
import type { StockClaim, stockOrders } from './stockRows'

type Order = typeof stockOrders.$inferSelect
type Queued = StockClaim & { orderId: string }

function claimsOf(order: Order) {
  // Older carts predate the queue. Keep their shared priority ahead of any new picks.
  return order.change.claims ?? order.allocation.map(({ batch, quantity }) => ({ batch, quantity, position: 0 }))
}

export function reserveClaims(prior: Order | undefined, allocation: BatchAllocation[], position: number) {
  const previous = prior ? claimsOf(prior) : []
  return allocation.flatMap(({ batch, quantity }) => {
    const claims: StockClaim[] = []
    let needed = quantity
    // Reductions release the last picks first. Added units always join at the back.
    for (const claim of previous) {
      if (claim.batch !== batch || !needed) continue
      const retained = Math.min(needed, claim.quantity)
      claims.push({ ...claim, quantity: retained })
      needed -= retained
    }
    if (needed) claims.push({ batch, position, quantity: needed })
    return claims
  })
}

function availableTo(outlet: number, queue: Queued[], own?: string) {
  // For ties between legacy carts, protect every competing claim before our own.
  const ordered = queue.toSorted((a, b) =>
    a.position - b.position || Number(a.orderId === own) - Number(b.orderId === own))
  let retained = 0
  for (const claim of ordered) {
    const covered = Math.min(claim.quantity, outlet)
    if (claim.orderId === own) retained += covered
    outlet -= covered
  }
  return outlet + retained
}

export function stockPriority(orders: Order[]) {
  const sold = new Map<number, number>()
  const queues = new Map<number, Queued[]>()
  // The single PGlite transaction serializes picks. Only open claims compete.
  let next = 1
  for (const order of orders) {
    if (order.state === 'sold') {
      for (const line of order.allocation) sold.set(line.batch, (sold.get(line.batch) ?? 0) + line.quantity)
    } else if (order.state === 'open') {
      for (const claim of claimsOf(order)) {
        next = Math.max(next, claim.position + 1)
        const queue = queues.get(claim.batch) ?? []
        queue.push({ ...claim, orderId: order.orderId })
        queues.set(claim.batch, queue)
      }
    }
  }
  return {
    next, sold,
    outlet: (batch: number, total: number, own?: string) => availableTo(total, queues.get(batch) ?? [], own),
  }
}
