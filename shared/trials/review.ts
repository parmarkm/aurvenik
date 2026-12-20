import type { Action } from './actions'
import { prepareSop } from './eligibility'
import { canonical, checkRevision, ensure, requireReviewer, signedBatch, stamp } from './guards'
import type { Signature, SopReview, TrialBook, TrialContext, TrialRun } from './types'

function signature(run: TrialRun, ctx: TrialContext): Signature[] {
  const { decision, ...open } = run
  ensure(decision, 'Each batch requires a decision.')
  const { snapshot, ...attestation } = decision
  const prior = { ...open, revision: open.revision - 1 }
  ensure(signedBatch(prior, attestation, ctx) === snapshot, 'Batch evidence changed.', 409)
  const safety = run.observations.findLast(o => o.safety)
  ensure(safety, 'Review safety clearance.')
  return [
    { role: run.stage === 'T07' ? 'independent' : 'trial', operator: decision.operator, at: decision.at, snapshot },
    { role: 'safety', operator: safety.operator, at: safety.at, snapshot: ctx.digest(canonical(safety)) },
  ]
}

export function production(book: TrialBook, review: SopReview) {
  return book.releases.findLast(r => r.sku === review.sku && r.siteId === review.siteId)
}

function verify(book: TrialBook, review: SopReview, ctx: TrialContext) {
  const { selectedId, supportingIds, approvedPhotos, attachmentId } = review
  const prior = production(book, review)
  checkRevision(prior?.revision ?? 0, review.productionRevision)
  const blockers = prepareSop(book, { ...review, reviewRevision: review.revision }, ctx.evidence)
  ensure(!blockers.length, blockers.join(' · '))
  const runs = [selectedId, ...supportingIds].map(id => book.runs.find(r => r.id === id && r.siteId === ctx.siteId))
  const signatures = runs.flatMap(run => {
    ensure(run && run.sku === review.sku, 'Choose three batches at this site.', 409)
    return signature(run, ctx)
  })
  const media = ctx.evidence.filter(e => approvedPhotos.includes(e.id) || e.id === attachmentId)
  const current = prior?.withdrawal ? undefined : prior?.id
  const proposed = { ...review, revision: undefined, snapshot: undefined, signatures }
  const snapshot = ctx.digest(canonical({ proposed, media, current }))
  return { signatures, snapshot }
}

export function propose(book: TrialBook, action: Action<'prepareSop'>, ctx: TrialContext) {
  requireReviewer(ctx.actor)
  const selected = book.runs.find(r => r.id === action.selectedId && r.siteId === ctx.siteId)
  ensure(selected, 'Select a trial at this site.')
  const { sku, siteId } = selected
  const previous = book.reviews.findLast(r => r.sku === sku && r.siteId === siteId)
  checkRevision(previous?.revision ?? 0, action.reviewRevision)
  const { selectedId, supportingIds, approvedPhotos, notes, source, attachmentId, productionRevision } = action
  const review: SopReview = {
    id: ctx.operationId, sku, siteId, ...stamp(ctx), revision: action.reviewRevision + 1,
    selectedId, supportingIds: [...supportingIds], approvedPhotos: [...approvedPhotos], notes, source, attachmentId,
    productionRevision, signatures: [], snapshot: '',
  }
  const prepared = { ...review, ...verify(book, review, ctx) }
  return { ...book, reviews: [...book.reviews, prepared] }
}

export function currentReview(book: TrialBook, action: Action<'signReview' | 'promoteTrial'>, ctx: TrialContext) {
  requireReviewer(ctx.actor)
  const review = book.reviews.find(r => r.id === action.reviewId && r.siteId === ctx.siteId)
  ensure(review && !review.approvedId, 'Choose a pending review.', 409)
  const latest = book.reviews.findLast(r => r.siteId === review.siteId && r.sku === review.sku)
  ensure(latest?.id === review.id, 'The proposed SOP changed. Review the latest instructions.', 409)
  checkRevision(review.revision, action.revision)
  const { snapshot } = verify(book, review, ctx)
  ensure(snapshot === action.snapshot && snapshot === review.snapshot, 'The evidence changed. Prepare a new SOP.', 409)
  return review
}

export function sign(book: TrialBook, action: Action<'signReview'>, ctx: TrialContext) {
  const review = currentReview(book, action, ctx)
  ensure(!review.signatures.some(s => s.role === 'quality'), 'Quality review already signed.', 409)
  const signature: Signature = { ...stamp(ctx), role: 'quality', snapshot: review.snapshot }
  const signed = { ...review, revision: review.revision + 1, signatures: [...review.signatures, signature] }
  return { ...book, reviews: book.reviews.map(r => r === review ? signed : r) }
}
