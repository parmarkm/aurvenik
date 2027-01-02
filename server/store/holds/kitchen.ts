import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError } from '../../../shared/holds'
import { kitchenApproval, kitchenNumber, type KitchenApproval, type KitchenResult } from '../../../shared/kitchen/progress'
import type { StaffIdentity } from '../../../shared/staff'
import { write } from '../activity/context'
import { savedStep, saveStep } from '../holdRows/progress'
import { denied } from './access'
import { checkKitchenSession, kitchenAccess } from './kitchenAccess'
import { queue, ticket, type CorrectedOrders } from './kitchenReview'

type Clock = () => Date
type Grant = Awaited<ReturnType<typeof kitchenAccess>>
type Writer = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'execute'>

function conflict(): never {
  throw new HoldError('This kitchen review is no longer valid. Check the current ticket before continuing.', 409)
}

async function record(
  tx: Writer, grant: Grant, command: KitchenApproval, clock: Clock, corrected?: CorrectedOrders,
): Promise<KitchenResult> {
  const { operationId, action, proof, number } = command
  const saved = await savedStep(tx, operationId)
  if (saved) {
    if (saved.outlet !== grant.outlet || saved.actor !== grant.actor) denied()
    if (saved.number !== number || saved.action !== action || saved.proof !== proof) conflict()
    return { number, revision: saved.revision, action, at: saved.at }
  }
  const { orderId, status } = await ticket(tx, grant, number, corrected)
  if (status.next !== action || status.proof !== proof || operationId === orderId.toLowerCase()) conflict()
  return saveStep(tx, {
    operationId, orderId, action, actor: grant.actor, outlet: grant.outlet,
    proof, number, revision: status.revision, at: clock().toISOString(),
  }, grant.code)
}

function readKitchen(db: PgliteDatabase, installed: boolean, corrected?: CorrectedOrders) {
  return function read(user: StaffIdentity, number?: number) {
    return db.transaction(async tx => {
      const grant = await kitchenAccess(tx, user, installed, number === undefined ? 'queue' : 'ticket')
      const rows = number === undefined
        ? await queue(tx, grant, corrected)
        : [(await ticket(tx, grant, number, corrected)).status]
      checkKitchenSession()
      return rows
    })
  }
}

export function kitchenService(db: PgliteDatabase, clock: Clock, installed: boolean, corrected?: CorrectedOrders) {
  const read = readKitchen(db, installed, corrected)
  async function lookup(number: number, user: StaffIdentity) {
    if (!kitchenNumber.safeParse(number).success) throw new HoldError('Check the kitchen ticket number.', 400)
    return (await read(user, number))[0]
  }

  async function confirm(input: KitchenApproval, user: StaffIdentity) {
    const parsed = kitchenApproval.safeParse(input)
    if (!parsed.success) throw new HoldError('Check the ticket and confirm the kitchen action.', 400)
    return write(db, async tx => {
      const grant = await kitchenAccess(tx, user, installed, parsed.data.action)
      const result = await record(tx, grant, parsed.data, clock, corrected)
      checkKitchenSession()
      return result
    })
  }
  return { queue: (user: StaffIdentity) => read(user), ticket: lookup, confirm }
}
