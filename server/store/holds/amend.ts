import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../../shared/directory'
import { HoldError, amendHoldSchema, type AmendHold, type Held } from '../../../shared/holds'
import { hasStaffPermission } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { write } from '../activity/context'
import { find, updateHeld } from '../holdRows'
import { kitchenTicket, recoverAmendment, saveAmendment } from '../holdTickets'
import { checkClaim } from '../paymentClaim'
import { readMenu } from '../products'
import { readDirectory } from '../staffDirectoryRows'
import { amendHeldStock } from '../stock'
import { readMapping, readStaffScope } from '../workforce'

type Writer = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'update'>
type Reader = Pick<Writer, 'select' | 'selectDistinctOn'>

function denied(): never {
  throw new DirectoryError('Sign in at the correct counter and review the order again.', 403)
}

export async function holdOutlet(tx: Reader) {
  return (await readMapping(tx))?.outletId ?? null
}

async function authorize(tx: Reader, actor: string, outlet: string | null) {
  const user = currentOperator()
  if (!actor.trim() || (user !== undefined && user !== actor) || !sessionCurrent()) denied()
  if (outlet !== await holdOutlet(tx)) denied()
  const directory = await readDirectory(tx)
  if (!directory.revision) return
  const active = directory.accounts.find(row => row.username === actor && row.active)
  if (!active || !hasStaffPermission(active.role, 'counter') || (await readStaffScope(tx, active))?.blocked) denied()
}

function fingerprint(input: AmendHold, actor: string) {
  const { orderId, expectedRevision, productId, quantity } = input
  return createHash('sha256').update(JSON.stringify([actor, orderId, expectedRevision, productId, quantity])).digest('hex')
}

async function checkedChange(tx: Reader, held: Held, input: AmendHold) {
  if ((held.revision ?? 0) !== input.expectedRevision) {
    throw new HoldError('This kitchen ticket changed. Resume the latest order and review again.', 409)
  }
  const index = held.items.findIndex(line => line.productId === input.productId)
  if (index < 0) throw new HoldError('Select an existing held item.', 400)
  const menu = await readMenu(tx)
  if (held.menuRevision !== menu.revision) throw new HoldError('The menu changed. Review the held order.', 409)
  return { index, before: held.items[index].quantity }
}

async function confirm(tx: Writer, input: AmendHold, actor: string, now: Date, day: string) {
  const { operationId, orderId, quantity } = input
  const row = await find(tx, orderId)
  if (!row?.held) throw new HoldError('This order is no longer on hold.', 409)
  await authorize(tx, actor, row.outlet)
  const key = fingerprint(input, actor)
  const saved = await recoverAmendment(tx, operationId, key)
  if (saved) return saved
  checkClaim(row, now)
  const ticket = kitchenTicket(row)
  const { index, before } = await checkedChange(tx, row.held, input)
  if (before === quantity) {
    await saveAmendment(tx, operationId, key, row.held)
    return row.held
  }
  const revision = input.expectedRevision + 1
  const items = row.held.items.map((item, i) => i === index ? { ...item, quantity } : item)
  const result = { ...row.held, items, revision }
  await amendHeldStock(tx, result, operationId, day, now)
  const lines = ticket.lines.map(({ name }, i) => ({ name, quantity: items[i].quantity }))
  const slip = { operationId, revision, createdAt: now.toISOString(), name: lines[index].name, before, quantity, lines }
  await saveAmendment(tx, operationId, key, result, slip)
  await updateHeld(tx, result)
  return result
}

export function amendOrder(db: PgliteDatabase, clock: () => Date, day?: (date: Date) => string) {
  return async (input: AmendHold, actor: string) => {
    const parsed = amendHoldSchema.safeParse(input)
    if (!parsed.success || parsed.data.orderId === parsed.data.operationId) {
      throw new HoldError('Check the kitchen amendment details.', 400)
    }
    if (!day) throw new HoldError('Kitchen amendments require the active counter.', 409)
    return write(db, async tx => {
      const now = clock()
      const result = await confirm(tx, parsed.data, actor, now, day(now))
      if (!sessionCurrent()) denied()
      return result
    })
  }
}
