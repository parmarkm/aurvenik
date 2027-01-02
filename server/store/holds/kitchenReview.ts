import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError } from '../../../shared/holds'
import { kitchenAllowed, type KitchenAction, type KitchenStatus } from '../../../shared/kitchen/progress'
import { kitchenSources } from '../holdRows'
import type { kitchenAccess } from './kitchenAccess'

type Grant = Awaited<ReturnType<typeof kitchenAccess>>
type Source = Awaited<ReturnType<typeof kitchenSources>>[number]
type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>
export type CorrectedOrders = (tx: Pick<PgliteDatabase, 'select'>, orders: string[]) => Promise<Set<string>>

function nextStep(stage: KitchenStatus['stage'], paid: boolean): KitchenAction | undefined {
  if (stage === 'received') return 'start'
  if (stage === 'preparing') return 'ready'
  if (stage === 'ready' && paid) return 'handoff'
}

const stages = { start: 'preparing', ready: 'ready', handoff: 'handed-over' } as const

function review(source: Source, grant: Grant) {
  const { orderId, step, ...instructions } = source
  const stage = step ? stages[step.action] : 'received'
  const status: KitchenStatus = {
    ...instructions, outlet: grant.code, stage, updatedAt: step?.at ?? source.createdAt,
  }
  const next = nextStep(stage, status.paid)
  if (next && kitchenAllowed(grant.role, next)) {
    status.next = next
    const snapshot = JSON.stringify(['kitchen', grant, orderId, status])
    status.proof = createHash('sha256').update(snapshot).digest('hex')
  }
  return { orderId, status }
}

async function currentSources(tx: Reader, grant: Grant, corrected?: CorrectedOrders, number?: number) {
  const rows = await kitchenSources(tx, grant.outlet, number)
  // Preserve completed handoffs as historical evidence. Only unpaid or uncredited orders can progress.
  const pending = rows.filter(row => row.paid && row.step?.action !== 'handoff')
  if (!corrected || !pending.length) return rows
  const stopped = await corrected(tx, pending.map(row => row.orderId))
  if (number !== undefined && stopped.size) {
    throw new HoldError('This bill has a credit note. Stop preparation and do not hand over the order.', 409)
  }
  return rows.filter(row => !stopped.has(row.orderId))
}

export async function queue(tx: Reader, grant: Grant, corrected?: CorrectedOrders) {
  const rows = await currentSources(tx, grant, corrected)
  return rows.map(row => review(row, grant).status)
}

export async function ticket(tx: Reader, grant: Grant, number: number, corrected?: CorrectedOrders) {
  const rows = await currentSources(tx, grant, corrected, number)
  if (rows.length !== 1) {
    throw new HoldError('No current kitchen ticket matches that number here. Check the outlet and cancellations.', 409)
  }
  return review(rows[0], grant)
}
