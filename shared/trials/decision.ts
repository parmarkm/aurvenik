import type { Action, DecisionInput } from './actions'
import { comparePortions } from './cost'
import { ensure, requireReviewer, signedBatch, stamp } from './guards'
import { evaluatePanel } from './panel'
import { criticalFailure, passBlockers, tastingBlockers } from './safety'
import type { TrialBook, TrialContext, TrialRun } from './types'

function control(book: TrialBook, b: TrialRun) {
  const a = book.runs.find(r => r.stage === 'T03' && r.branch === 'A' && r.comparisonId === b.comparisonId &&
    r.siteId === b.siteId && r.sku === b.sku)
  ensure(a && b.stage === 'T03' && b.branch === 'B', 'Choose T03 B with its matched control.')
  return a
}

export function panelReview(book: TrialBook, run: TrialRun, action: Action<'evaluatePanel'>, ctx: TrialContext) {
  requireReviewer(ctx.actor)
  const a = control(book, run)
  const { pairs, selection } = action
  const blockers = [...tastingBlockers(a), ...tastingBlockers(run)]
  ensure(!blockers.length, blockers.join(' · '))
  const result = evaluatePanel(pairs, a, run)
  if (selection === 'B') ensure(result.qualifies, result.blockers.join(' · '))
  const panel = { pairs: structuredClone(pairs), selection, controlId: a.id, ...stamp(ctx) }
  return { ...run, panel }
}

export function portionReview(run: TrialRun, action: Action<'comparePortions'>, ctx: TrialContext) {
  requireReviewer(ctx.actor)
  const blockers = tastingBlockers(run)
  ensure(!blockers.length, blockers.join(' · '))
  const { applicable, blockers: issues } = comparePortions(run.formula.productId, action.sizes)
  ensure(run.stage === 'T04' && applicable, 'T04 is for C02 and Coffee Partners.')
  ensure(!issues.length, issues.join(' · '))
  return { ...run, sizes: structuredClone(action.sizes), portionReview: stamp(ctx) }
}

function verifyPass(book: TrialBook, run: TrialRun, input: DecisionInput, ctx: TrialContext) {
  const blockers = passBlockers(run, ctx.evidence)
  ensure(!blockers.length, blockers.join(' · '))
  if (run.stage === 'T06') ensure(input.fullLoad, 'Confirm the full load was actually tested.')
  if (run.stage === 'T07') ensure(input.unaided, 'Confirm an unaided execution or repeat the trial.')
  if (run.stage === 'T03' && run.branch === 'B') {
    const result = evaluatePanel(run.panel?.pairs ?? [], control(book, run), run)
    ensure(result.qualifies, result.blockers.join(' · '))
  }
}

export function recordDecision(book: TrialBook, run: TrialRun, input: DecisionInput, ctx: TrialContext): TrialRun {
  if (input.outcome === 'Pass') verifyPass(book, run, input, ctx)
  if (input.outcome === 'Revise' || input.outcome === 'Hold') {
    ensure(input.responsible && input.due, 'Name the person responsible and due date.')
  }
  if (run.observations.some(o => criticalFailure(run, o))) {
    ensure(input.disposition, 'Record isolation, affected lots, time and disposal.')
  }
  const attestation = { ...input, ...stamp(ctx) }
  const snapshot = signedBatch(run, attestation, ctx)
  return { ...run, decision: { ...attestation, snapshot } }
}
