import { randomUUID } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { cancellationKeySchema, cancelHoldSchema, HoldError, holdInputSchema, type CancelHold } from '../../../shared/holds'
import type { KitchenCancellation } from '../../../shared/kitchen'
import { currentOperator, sessionCurrent } from '../../operator'
import { write } from '../activity/context'
import { find, findCancellation, finishHold } from '../holdRows'
import { cancellationTicket } from '../holdTickets'
import { checkClaim } from '../paymentClaim'
import { readSites } from '../sites'
import { cancelStock, heldReservation } from '../stock'
import { authorize, denied, holdOutlet } from './access'

type Transaction = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'update'>
type Hold = Awaited<ReturnType<typeof find>>

function checked<T>(value: T) {
  if (!sessionCurrent()) denied()
  return value
}

function requireOrderId(orderId: string) {
  if (!holdInputSchema.shape.operationId.safeParse(orderId).success) {
    throw new HoldError('Check the held order ID.', 400)
  }
}

async function outletCode(tx: Transaction, id: string | null) {
  const site = id && (await readSites(tx)).find(row => row.id === id)
  if (!site) throw new HoldError('Reconcile the original outlet before cancelling this ticket.', 409)
  return site.code
}

async function authorizedOrder(tx: Transaction, orderId: string, actor: string, installed: boolean) {
  const row = await find(tx, orderId)
  if (installed) await authorize(tx, actor, row ? row.outlet : await holdOutlet(tx))
  else if (row?.outlet) denied()
  if (!row) throw new HoldError('No held order matches this ID.', 400)
  return row
}

async function review(tx: Transaction, orderId: string, actor: string, now: Date) {
  const row = await authorizedOrder(tx, orderId, actor, true)
  checkClaim(row, now)
  const outlet = await outletCode(tx, row.outlet)
  const ticket = await cancellationTicket(tx, row)
  const reservedUnits = await heldReservation(tx, orderId, now)
  return checked({ ...ticket, outlet, reservedUnits })
}

async function replay(tx: Transaction, input: CancelHold, actor: string) {
  const prior = await findCancellation(tx, input.operationId)
  if (!prior) return
  if (prior.actor !== actor || prior.orderId !== input.orderId || prior.cancellation?.revision !== input.expectedRevision) {
    throw new HoldError('That cancellation reference was used for a different request.', 409)
  }
  return prior.cancellation
}

async function notice(tx: Transaction, row: Hold, now: Date, input?: CancelHold): Promise<KitchenCancellation | undefined> {
  // Legacy unticketed orders can still be cleared, never assigned a fabricated KOT or site.
  if (!input && (!row.outlet || !row.ticketLines)) return
  const outlet = await outletCode(tx, row.outlet)
  const { ticket, revision } = await cancellationTicket(tx, row)
  if (input && revision !== input.expectedRevision) {
    throw new HoldError('This ticket changed. Review the latest quantities before cancelling.', 409)
  }
  const operationId = input?.operationId ?? randomUUID()
  return { operationId, outlet, number: ticket.number, revision, createdAt: now.toISOString() }
}

async function close(tx: Transaction, row: Hold, actor: string, now: Date, installed: boolean, input?: CancelHold) {
  if (!input && row.state === 'discarded') return
  if (!row.held) throw new HoldError('This order is already closed. Check Sales or the cancellation notice.', 409)
  checkClaim(row, now)
  const cancellation = await notice(tx, row, now, input)
  if (installed) {
    await heldReservation(tx, row.operationId, now)
    await cancelStock(tx, row.operationId)
  }
  const closure = cancellation && { cancellation, cancelledBy: actor }
  await finishHold(tx, row.operationId, 'discarded', closure)
  return cancellation
}

async function read(tx: Transaction, key: string, actor: string) {
  const outlet = await holdOutlet(tx)
  await authorize(tx, actor, outlet)
  if (!outlet) throw new HoldError('Reconcile the outlet before looking up a cancellation.', 409)
  const record = await findCancellation(tx, key, outlet)
  if (!record?.cancellation) throw new HoldError('No cancellation notice matches that reference at this counter.', 409)
  return checked(record.cancellation)
}

function requireCounter(installed: boolean) {
  if (!installed) throw new HoldError('Kitchen cancellations require the active counter.', 409)
}

export function cancellations(db: PgliteDatabase, clock: () => Date, installed: boolean) {
  async function reviewCancellation(orderId: string, actor: string) {
    requireOrderId(orderId)
    requireCounter(installed)
    return db.transaction(tx => review(tx, orderId, actor, clock()))
  }
  async function readCancellation(key: string, actor: string) {
    if (!cancellationKeySchema.safeParse(key).success) throw new HoldError('Check the KOT number or cancellation reference.', 400)
    requireCounter(installed)
    return db.transaction(tx => read(tx, key, actor))
  }
  return { reviewCancellation, readCancellation, ...commands(db, clock, installed) }
}

function commands(db: PgliteDatabase, clock: () => Date, installed: boolean) {
  async function cancelHeldOrder(command: CancelHold, actor: string) {
    const parsed = cancelHoldSchema.safeParse(command)
    if (!parsed.success) throw new HoldError('Check the kitchen cancellation details.', 400)
    requireCounter(installed)
    return write(db, async tx => {
      const input = parsed.data
      const row = await authorizedOrder(tx, input.orderId, actor, installed)
      const saved = await replay(tx, input, actor) ?? await close(tx, row, actor, clock(), installed, input)
      if (!saved) throw new HoldError('Reconcile this kitchen ticket before cancelling.', 409)
      return checked(saved)
    })
  }
  async function discard(operationId: string) {
    requireOrderId(operationId)
    const actor = currentOperator() ?? 'local-demo'
    return write(db, async tx => {
      const row = await authorizedOrder(tx, operationId, actor, installed)
      await close(tx, row, actor, clock(), installed)
      return checked({ operationId })
    })
  }
  return { cancelHeldOrder, discard }
}
