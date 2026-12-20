import { formulaDiff, trialBlockers, type Formula } from '../formula'
import type { Action } from './actions'
import { comparePortions } from './cost'
import { canonical, checkRevision, ensure, sequence } from './guards'
import type { TrialBook, TrialContext, TrialRun } from './types'

type Start = Action<'startTrial' | 'forkTrial'>

function candidate(action: Start, parent: TrialRun | undefined, ctx: TrialContext) {
  if (action.action === 'forkTrial') {
    ensure(parent, 'Choose a parent trial at this site.')
    const { draftId, draftRevision, formula, referenceId } = parent
    return { draftId, draftRevision, formula, referenceId }
  }
  const draft = ctx.drafts.find(d => d.id === action.draftId)
  ensure(draft, 'Choose a saved draft at this site.', 409)
  checkRevision(draft.revision, action.draftRevision)
  ensure(!draft.parentTrialId || draft.parentTrialId === action.parentId, 'Keep the draft’s parent trial.', 409)
  const { id: draftId, revision: draftRevision, formula, referenceId } = draft
  return { draftId, draftRevision, formula, referenceId }
}

function validateStage(action: Start, parent: TrialRun | undefined, formula: Formula) {
  const { stage, branch, load, change } = action
  ensure(formula.loads.includes(load), 'Use one of the approved load profiles.')
  if (parent) {
    ensure(parent.sku === formula.sku, 'A repeat must use the same SKU.')
    if (formulaDiff(parent.formula, formula).length) ensure(change, 'Explain the change from the parent.')
  }
  if (stage === 'T01') ensure(branch === 'A', 'T01 records the A control.')
  if (stage === 'T02') {
    ensure(parent && parent.branch === branch, 'Choose a parent with the same branch for T02.')
    const diffs = formulaDiff(parent.formula, formula)
    ensure(diffs.length === 1 && /^(steps\[|programme\.)/.test(diffs[0].path), 'T02 tests one process change only.')
  }
  if (stage === 'T04') ensure(comparePortions(formula.productId, []).applicable, 'T04 is for C02 and Coffee Partners.')
  if (stage === 'T06') ensure(load === formula.loads.at(-1), 'T06 requires the intended full load.')
}

function comparisonCodes(runs: TrialRun[], action: Start, ctx: TrialContext) {
  if (action.stage !== 'T03') return
  ensure(action.comparisonId, 'Choose a comparison group for A and B.')
  const group = runs.filter(r => r.stage === 'T03' && r.comparisonId === action.comparisonId)
  ensure(!group.some(r => r.branch === action.branch), 'This group already has that branch. Start another group.', 409)
  if (group[0]) return group[0].codes
  const first = ctx.randomInt(100, 1000)
  const other = ctx.randomInt(100, 999)
  return { A: String(first), B: String(other >= first ? other + 1 : other) }
}

export function startTrial(book: TrialBook, action: Start, ctx: TrialContext): TrialBook {
  const { actor, siteId, now, operationId: id } = ctx
  const { parentId, stage, branch, load, change, comparisonId } = action
  const parent = book.runs.find(r => r.siteId === siteId && r.id === parentId)
  ensure(!parentId || parent, 'Choose a parent at this site.')
  const source = candidate(action, parent, ctx)
  const blockers = trialBlockers(source.formula)
  ensure(!blockers.length, blockers.join(' · '))
  validateStage(action, parent, source.formula)
  const { sku } = source.formula
  const prior = book.runs.filter(r => r.siteId === siteId && r.sku === sku)
  const codes = comparisonCodes(prior, action, ctx)
  const protocol = 'NuArk R04'
  const specHash = ctx.digest(canonical({ formula: source.formula, branch, protocol }))
  const selectionId = prior.findLast(r => r.specHash === specHash && r.panel?.selection === 'B' &&
    r.decision?.outcome === 'Pass')?.id
  const run: TrialRun = {
    id, siteId, sku, ...structuredClone(source), parentId, stage, branch, load, change, comparisonId, codes, selectionId,
    version: sequence('V', prior.length + 1), batchId: 'B-' + id, protocol, specHash, revision: 1,
    chef: actor.username, startedAt: now, observations: [],
  }
  return { ...book, runs: [...book.runs, run] }
}
