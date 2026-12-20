import type { Action } from './actions'
import { checkRevision, ensure, sequence, stamp } from './guards'
import { currentReview, production } from './review'
import type { Signature, SopRelease, TrialBook, TrialContext } from './types'

export function promote(book: TrialBook, action: Action<'promoteTrial'>, ctx: TrialContext) {
  ensure(ctx.actor.role === 'admin', 'The Owner must confirm kitchen release.', 403)
  const review = currentReview(book, action, ctx)
  checkRevision(review.productionRevision, action.productionRevision)
  const signatures = review.signatures
  ensure(signatures.some(s => s.role === 'quality' && s.snapshot === review.snapshot), 'Sign quality review first.')
  const approval: Signature = { ...stamp(ctx), role: 'owner', snapshot: review.snapshot }
  const id = ctx.operationId
  const signed = { ...review, signatures: [...signatures, approval], approvedId: id, revision: review.revision + 1 }
  const prior = production(book, review)
  const revision = review.productionRevision + 1
  const selected = book.runs.find(r => r.id === review.selectedId)!
  const release: SopRelease = {
    id, sku: review.sku, siteId: ctx.siteId, revision, version: sequence('P', revision), sopId: 'SOP-' + id,
    review: structuredClone(signed), formula: structuredClone(selected.formula), defects: [], effectiveAt: ctx.now,
    supersedes: prior?.withdrawal ? undefined : prior?.id,
  }
  const releases = book.releases.map(r => r.id === release.supersedes ? { ...r, supersededBy: id } : r)
  const reviews = book.reviews.map(r => r === review ? signed : r)
  return { ...book, releases: [...releases, release], reviews }
}

export function annotate(book: TrialBook, action: Action<'reportDefect' | 'withdrawSop'>, ctx: TrialContext) {
  const release = book.releases.find(r => r.siteId === ctx.siteId && r.id === action.releaseId)
  ensure(release, 'Choose a release at this site.', 403)
  const entry = { reason: action.reason, ...stamp(ctx) }
  let next: SopRelease
  if (action.action === 'withdrawSop') {
    ensure(ctx.actor.role === 'admin', 'Only the Owner may withdraw a release.', 403)
    ensure(!release.supersededBy && !release.withdrawal, 'Choose the current kitchen release.', 409)
    next = { ...release, withdrawal: entry }
  } else {
    const stepId = action.stepId
    ensure(!stepId || release.formula.steps.some(s => s.id === stepId), 'Choose a step in this SOP.')
    next = { ...release, defects: [...release.defects, { ...entry, stepId }] }
  }
  return { ...book, releases: book.releases.map(r => r === release ? next : r) }
}
