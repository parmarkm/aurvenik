import { HoldError } from '../../shared/holds'

export type Reservation = { claimId: string | null; claimUntil: number | null }
export const cleared = { claimId: null, claimUntil: null }

export function busy() {
  return new HoldError('Another window is confirming this payment. Wait or cancel it there.', 409)
}

export function owner(row: Reservation, now: Date) {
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
