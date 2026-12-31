import type { BillEntry, BillingContext } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import type { BookingStatus, Lookup } from '../../../shared/preorders/counter'
import type { StaffIdentity } from '../../../shared/staff'
import { decidePreorderAction, deny } from '../preorders'
import { snapshot } from './review'
import type { Reader } from './rows'

export function selected(ctx: BillingContext, reference: number) {
  const row = ctx.entries.find(entry => entry.revision === reference)
  if (!row || row.change.kind !== 'preorder' || row.change.order.siteId !== ctx.outletId) {
    throw new CompanyError('Check the booking number for this outlet.', 400)
  }
  return { row, ...row.change }
}

function status(ctx: BillingContext, reference: number, purpose?: Lookup['kind']): BookingStatus {
  const { row, readyAt } = selected(ctx, reference)
  const final = ctx.entries.find(entry => 'original' in entry.change && entry.change.original === row.id &&
    (entry.change.kind === 'cancel' || entry.change.kind === 'fulfil'))
  const state = !final ? 'open' : final.change.kind === 'cancel' ? 'cancelled' : 'fulfilled'
  const missing = purpose === 'fulfil' && row.pickup?.identity
  const site = ctx.tax.sites.find(item => item.id === ctx.outletId)
  const settled = state === 'fulfilled' && final?.document?.order.settlement === 'cash' && !!final.receipt
  return {
    reference, readyAt, state,
    ...(site && { outlet: site.code + ' · ' + site.location }),
    ...(state === 'open' && { timing: row.terms?.advance }),
    ...(missing && { needsAddress: !missing.address, needsPin: !missing.pin }),
    ...(purpose === 'pickup' && { handover: settled }),
  }
}

export function bookedStatus(ctx: BillingContext, entry: BillEntry) {
  if (entry.change.kind === 'preorder') return status(ctx, entry.revision)
  if (entry.change.kind !== 'fulfil' && entry.change.kind !== 'cancel') deny()
  const { original } = entry.change
  const booking = ctx.entries.find(item => item.id === original)
  if (!booking) deny()
  return status(ctx, booking.revision)
}

export async function lookup(tx: Reader, now: Date, input: Lookup, user: StaffIdentity) {
  const authority = await decidePreorderAction(tx, user)
  if (!authority?.actions.length) deny()
  if (input.kind !== 'recover') {
    if (!authority.actions.includes(input.kind)) deny()
    return status(await snapshot(tx, now), input.reference, input.kind)
  }
  const ctx = await snapshot(tx, now)
  const entry = ctx.entries.find(row => row.id === input.id && row.actor === user.username && row.pickup)
  if (!entry) throw new CompanyError('Booking result unknown. Reconcile with the Owner before repeating.', 409)
  const action = entry.change.kind === 'preorder' ? 'book' : entry.change.kind
  if ((action !== 'book' && action !== 'fulfil' && action !== 'cancel') || !authority.actions.includes(action)) deny()
  return bookedStatus(ctx, entry)
}
