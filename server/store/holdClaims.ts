import { write } from './activity/context'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { claimSeconds, HoldError, holdClaimSchema, type Held, type HoldClaim } from '../../shared/holds'
import { find, holds } from './holdRows'
import { reserveHeldStock } from './stock'

type Clock = () => Date
type Transaction = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'update'>
type Reservation = Pick<typeof holds.$inferSelect, 'claimId' | 'claimUntil'>
type Active = Reservation & { held: Held }
export const cleared = { claimId: null, claimUntil: null }

function busy() {
  return new HoldError('Another window is confirming this payment. Wait or cancel it there.', 409)
}

function owner(row: Reservation, now: Date) {
  return row.claimUntil !== null && now.getTime() < row.claimUntil ? row.claimId : null
}

// Legacy clients can settle an unclaimed hold. A submitted claim must always
// match an active reservation, including after another cashier has cancelled.
export function checkClaim(row: Reservation, now: Date, claimId?: string) {
  const current = owner(row, now)
  if (current && current !== claimId) throw busy()
  if (!current && claimId !== undefined) {
    throw new HoldError('This payment reservation expired or was cancelled. Review the order again.', 409)
  }
}

async function reserve(tx: Transaction, input: HoldClaim, row: Active, now: Date, day?: string) {
  const current = owner(row, now)
  if (current && current !== input.claimId) throw busy()
  if (day) await reserveHeldStock(tx, row.held, input.claimId, day)
  // A response retry reports only time left on the original reservation.
  if (current && row.claimUntil !== null) {
    return { seconds: Math.floor((row.claimUntil - now.getTime()) / 1000) }
  }
  const claimUntil = now.getTime() + claimSeconds * 1000
  await tx.update(holds).set({ claimId: input.claimId, claimUntil }).where(eq(holds.operationId, input.operationId))
  return { seconds: claimSeconds }
}

async function release(tx: Transaction, input: HoldClaim, row: Reservation) {
  if (row.claimId && row.claimId !== input.claimId) throw busy()
  if (row.claimId) await tx.update(holds).set(cleared).where(eq(holds.operationId, input.operationId))
  return { released: true } as const
}

type Change<T> = (tx: Transaction, input: HoldClaim, row: Active, now: Date, day?: string) => Promise<T>

export function claims(db: PgliteDatabase, clock: Clock, day?: (date: Date) => string) {
  function change<T>(input: HoldClaim, action: Change<T>) {
    // The single PGlite connection serializes claims with checkout and discard.
    return write(db, async tx => {
      const parsed = holdClaimSchema.safeParse(input)
      if (!parsed.success) throw new HoldError('Check the order and reservation IDs.', 400)
      const row = await find(tx, parsed.data.operationId)
      if (!row?.held) throw new HoldError('This held order is no longer available. Check Sales.', 409)
      const now = clock()
      return action(tx, parsed.data, { ...row, held: row.held }, now, day?.(now))
    })
  }

  return {
    claim: (input: HoldClaim) => change(input, reserve),
    release: (input: HoldClaim) => change(input, release),
  }
}
