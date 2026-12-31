import { createHash } from 'node:crypto'
import { estimateOrder, type BillDraft, type BillingContext, type BillingPreview } from '../../../shared/billing'
import { bookingBuyer, validateIdentity } from '../../../shared/billing/pickup'
import { CompanyError } from '../../../shared/company'
import { checkPickupClassification, pickupLines, proposedPolicy, type PosPolicy } from '../../../shared/posBilling'
import type { Authority } from '../../../shared/preorders'
import type { PickupDraft } from '../../../shared/preorders/counter'
import { currentPos } from './posRows'
import { selected } from './pickupStatus'
import { review } from './review'
import type { Reader } from './rows'

export function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export async function approved(tx: Reader, ctx: BillingContext) {
  const last = await currentPos(tx)
  const policy = last?.policy
  if (!last || !policy || policy.config.siteId !== ctx.outletId) throw new CompanyError('Review POS billing for this outlet.', 409)
  const checked = proposedPolicy(ctx, last, { ...policy, id: last.id, revision: last.revision }, policy.actor)
  if (!checked || checked.registrationId !== policy.registrationId || checked.gstin !== policy.gstin ||
    policy.legalName !== checked.legalName) throw new CompanyError('Review the POS registration.', 409)
  return policy
}

function booking(ctx: BillingContext, change: Extract<PickupDraft['change'], { kind: 'book' }>, policy: PosPolicy) {
  const identity = validateIdentity(change.buyer, ctx.pickup!.rules)
  ctx.pickup!.identity = identity
  for (const item of change.items) {
    const product = ctx.menu.products.find(row => row.id === item.productId && row.active)
    if (!product || product.stockMode === 'made-to-order') throw new CompanyError('Choose available finished stock.', 400)
  }
  const order = {
    ...bookingBuyer(identity), siteId: policy.config.siteId, market: 'retail', channel: 'takeaway',
    settlement: 'cash', lines: pickupLines(ctx, policy, change.items),
  } as const
  return { kind: 'preorder' as const, readyAt: change.readyAt, order }
}

function terminal(ctx: BillingContext, change: Exclude<PickupDraft['change'], { kind: 'book' }>) {
  const { row, order } = selected(ctx, change.reference)
  const original = row.id
  if (change.kind === 'cancel') return { kind: 'cancel' as const, original, reason: change.reason }
  if (order.settlement !== 'cash' || order.market !== 'retail') {
    throw new CompanyError('Use the full Billing review for these terms.', 400)
  }
  ctx.completion = change.completion
  return { kind: 'fulfil' as const, original }
}

function estimate(ctx: BillingContext, preview: BillingPreview, pos: PosPolicy) {
  const order = preview.order!
  for (const line of order.lines) {
    const allocated = preview.batches?.filter(row => row.productId === line.productId)
      .reduce((sum, row) => sum + row.quantity, 0)
    if (allocated !== line.quantity) throw new CompanyError('Insufficient eligible batches for this pickup.', 409)
  }
  const document = estimateOrder(ctx, order, preview.terms!)
  checkPickupClassification(pos, document)
  return document.totals.payable
}

export async function preparePickup(tx: Reader, ctx: BillingContext, draft: PickupDraft, grant: Authority, actor: string) {
  const { id, companyId, change } = draft
  const { revision, address, pin, directoryRevision } = grant
  ctx.pickup = { rules: { revision, address, pin }, request: digest(draft) }
  const pos = change.kind === 'cancel' ? undefined : await approved(tx, ctx)
  const input: BillDraft = {
    id, companyId, revision: ctx.entries.length,
    change: change.kind === 'book' ? booking(ctx, change, pos!) : terminal(ctx, change),
  }
  const { preview } = await review(tx, new Date(ctx.now), input, { actor, directoryRevision }, undefined, ctx)
  if (preview.document && pos) checkPickupClassification(pos, preview.document)
  const total = change.kind === 'book' ? estimate(ctx, preview, pos!) : preview.document?.totals.payable
  const lines = preview.order!.lines.map(({ productId, quantity }) => {
    const product = ctx.menu.products.find(p => p.id === productId)
    return { name: product?.name ?? productId, quantity, price: product?.price ?? 0 }
  })
  const readyAt = change.kind === 'book' ? change.readyAt : selected(ctx, change.reference).readyAt
  const proof = digest([preview.proof, ctx.pickup, pos?.revision, total, lines])
  const result = { proof, lines, readyAt, total, advance: ctx.preorderAdvance ?? 0, timing: preview.terms!.advance }
  return { input, preview: { ...preview, proof }, result }
}
