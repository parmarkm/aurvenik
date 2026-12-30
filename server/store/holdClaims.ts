import { requireReadiness } from './readiness'
import { readMenu } from './products'
import { write } from './activity/context'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { claimSeconds, HoldError, holdClaimSchema, type Held, type HoldClaim } from '../../shared/holds'
import { find, updateClaim } from './holdRows'
import { reserveHeldStock } from './stock'
import { busy, cleared, owner, type Reservation } from './paymentClaim'

type Clock = () => Date
type Transaction = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'update'>
type Active = Reservation & { held: Held }

async function reserve(tx: Transaction, input: HoldClaim, row: Active, now: Date, day?: string) {
  const current = owner(row, now)
  if (current && current !== input.claimId) throw busy()
  if (day) await reserveHeldStock(tx, row.held, input.claimId, day, now)
  // A response retry reports only time left on the original reservation.
  if (current && row.claimUntil !== null) {
    return { seconds: Math.floor((row.claimUntil - now.getTime()) / 1000) }
  }
  const claimUntil = now.getTime() + claimSeconds * 1000
  await updateClaim(tx, input.operationId, { claimId: input.claimId, claimUntil })
  return { seconds: claimSeconds }
}

async function release(tx: Transaction, input: HoldClaim, row: Reservation) {
  if (row.claimId && row.claimId !== input.claimId) throw busy()
  if (row.claimId) await updateClaim(tx, input.operationId, cleared)
  return { released: true } as const
}

type Change<T> = (tx: Transaction, input: HoldClaim, row: Active, now: Date, day?: string) => Promise<T>

export function claims(db: PgliteDatabase, clock: Clock, day?: (date: Date) => string) {
  function change<T>(input: HoldClaim, action: Change<T>, actor?: string) {
    // The single PGlite connection serializes claims with checkout and discard.
    return write(db, async tx => {
      const parsed = holdClaimSchema.safeParse(input)
      if (!parsed.success) throw new HoldError('Check the order and reservation IDs.', 400)
      const row = await find(tx, parsed.data.operationId)
      if (!row?.held) throw new HoldError('This held order is no longer available. Check Sales.', 409)
      const now = clock()
      if (actor !== undefined) {
        const current = owner(row, now)
        if (current && current !== parsed.data.claimId) throw busy()
        const { reviewed, reviewRef, operationId } = parsed.data
        const { items, service } = reviewed ?? row.held
        const menuRevision = reviewed?.menuRevision ?? (await readMenu(tx)).revision
        await requireReadiness(tx, { items, service, operationId, menuRevision, reviewRef }, actor, now)
      }
      return action(tx, parsed.data, { ...row, held: row.held }, now, day?.(now))
    })
  }

  return {
    claim: (input: HoldClaim, actor = 'local-demo') => change(input, reserve, actor),
    release: (input: HoldClaim) => change(input, release),
  }
}
