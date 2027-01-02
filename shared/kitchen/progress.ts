import { z } from 'zod'
import type { KitchenTicket } from '../kitchen'
import { hasStaffPermission, type StaffRole } from '../staff'

export const kitchenNumber = z.int().positive().max(2147483647)
export const kitchenApproval = z.strictObject({
  operationId: z.uuid().toLowerCase(),
  number: kitchenNumber,
  action: z.enum(['start', 'ready', 'handoff']),
  proof: z.string().regex(/^[a-f0-9]{64}$/),
  confirmed: z.literal(true),
})

export type KitchenApproval = z.infer<typeof kitchenApproval>
export type KitchenAction = KitchenApproval['action']
export type KitchenResult = Pick<KitchenApproval, 'number' | 'action'> & { revision: number; at: string }

export type KitchenStatus = Pick<KitchenTicket, 'number' | 'service' | 'lines' | 'createdAt'> & {
  outlet: string
  revision: number
  stage: 'received' | 'preparing' | 'ready' | 'handed-over'
  paid: boolean
  changedAtPayment?: boolean
  updatedAt: string
  next?: KitchenAction
  proof?: string
}

export function kitchenAllowed(role: StaffRole, action: KitchenAction | 'queue' | 'ticket') {
  const production = hasStaffPermission(role, 'production')
  const counter = hasStaffPermission(role, 'counter')
  if (action === 'handoff') return counter
  if (action === 'start' || action === 'ready') return production
  return production || counter
}
