import type { BillEntry, BillingContext } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import type { Authority } from '../../../shared/preorders'
import type { BookingStatus, Lookup } from '../../../shared/preorders/counter'
import type { StaffIdentity } from '../../../shared/staff'
import { decidePreorderAction, deny } from '../preorders'
import { recordedAt } from './handoverRows'
import { digest } from './pickupProof'
import { snapshot } from './review'
import type { Reader } from './rows'

export function selected(ctx: BillingContext, reference: number) {
  const row = ctx.entries.find(entry => entry.revision === reference)
  if (!row || row.change.kind !== 'preorder' || row.change.order.siteId !== ctx.outletId) {
    throw new CompanyError('Check the booking number for this outlet.', 400)
  }
  return { row, ...row.change }
}

function booking(ctx: BillingContext, reference: number, purpose?: Lookup['kind']) {
  const { row, readyAt } = selected(ctx, reference)
  const final = ctx.entries.find(entry => 'original' in entry.change && entry.change.original === row.id &&
    (entry.change.kind === 'cancel' || entry.change.kind === 'fulfil'))
  const state = !final ? 'open' : final.change.kind === 'cancel' ? 'cancelled' : 'fulfilled'
  const missing = purpose === 'fulfil' && row.pickup?.identity
  const site = ctx.tax.sites.find(item => item.id === ctx.outletId)
  const status: BookingStatus = {
    reference, readyAt, state,
    ...(site && { outlet: site.code + ' · ' + site.location }),
    ...(state === 'open' && { timing: row.terms?.advance }),
    ...(missing && { needsAddress: !missing.address, needsPin: !missing.pin }),
  }
  return { row, final, status }
}

function adjusted(ctx: BillingContext, issue: string) {
  return ctx.entries.some(({ change }) =>
    (change.kind === 'credit' || change.kind === 'debit') && change.original === issue)
}

export async function reviewHandover(tx: Reader, ctx: BillingContext, reference: number, user: StaffIdentity, grant: Authority) {
  const { row, final, status } = booking(ctx, reference)
  const result = { booking: row.id, issue: final?.id, status }
  status.handover = false
  if (final?.change.kind !== 'fulfil' || final.document?.order.settlement !== 'cash' || !final.receipt) return result

  const { facts, order } = final.document
  status.receipt = final.receipt
  status.items = order.lines.map(({ quantity }, index) => ({ name: facts.lines[index].item, quantity }))
  const at = await recordedAt(tx, row.id)
  if (at) status.handedOverAt = at
  else if (adjusted(ctx, final.id)) status.adjusted = true
  else {
    status.handover = true
    status.handoverProof = digest(['handover', user.username, user.role, grant.companyId, grant.outletId,
      grant.revision, grant.directoryRevision, row.id, final.id, status])
  }
  return result
}

export function bookedStatus(ctx: BillingContext, entry: BillEntry) {
  if (entry.change.kind === 'preorder') return booking(ctx, entry.revision).status
  if (entry.change.kind !== 'fulfil' && entry.change.kind !== 'cancel') deny()
  const { original } = entry.change
  const source = ctx.entries.find(item => item.id === original)
  if (!source) deny()
  return booking(ctx, source.revision).status
}

export async function lookup(tx: Reader, now: Date, input: Lookup, user: StaffIdentity) {
  const authority = await decidePreorderAction(tx, user)
  if (!authority?.actions.length) deny()
  if (input.kind !== 'recover') {
    if (!authority.actions.includes(input.kind)) deny()
    const ctx = await snapshot(tx, now)
    if (input.kind === 'pickup') return (await reviewHandover(tx, ctx, input.reference, user, authority)).status
    return booking(ctx, input.reference, input.kind).status
  }
  const ctx = await snapshot(tx, now)
  const entry = ctx.entries.find(row => row.id === input.id && row.actor === user.username && row.pickup)
  if (!entry) throw new CompanyError('Booking result unknown. Reconcile with the Owner before repeating.', 409)
  const action = entry.change.kind === 'preorder' ? 'book' : entry.change.kind
  if ((action !== 'book' && action !== 'fulfil' && action !== 'cancel') || !authority.actions.includes(action)) deny()
  return bookedStatus(ctx, entry)
}
