import { z } from 'zod'

export const replenishmentSchema = z.strictObject({
  operationId: z.uuid(),
  quantity: z.int().min(1).max(999),
})
export type ReplenishmentInput = z.infer<typeof replenishmentSchema>
export type Replenishment = ReplenishmentInput & { requestedAt: string; sent: number; cancelled?: true }
export type ReplenishmentLink = { requestId: string; quantity: number }

export function outstanding(request: Replenishment) {
  return request.cancelled ? 0 : request.quantity - request.sent
}

export function linkDispatch(requests: Replenishment[], quantity: number) {
  let remaining = quantity
  const links: ReplenishmentLink[] = []
  const updated = requests.map(request => {
    const sent = Math.min(remaining, outstanding(request))
    if (sent === 0) return request
    remaining -= sent
    links.push({ requestId: request.operationId, quantity: sent })
    return { ...request, sent: request.sent + sent }
  })
  return { updated, links }
}
