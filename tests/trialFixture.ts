import { createHash } from 'node:crypto'
import { blankFormula, blankIngredient, blankStep } from '../shared/formula'
import type { Evidence } from '../shared/trialTypes'
import { applyTrial, chefWeights, type DecisionInput, type ObservationInput, type SopInput, type Stage,
  type TrialAction, type TrialBook, type TrialContext, type TrialRun } from '../shared/trials'

export const pilot = { username: 'test-pilot', role: 'chef' } as const
export const quality = { username: 'test-review', role: 'executive-chef' } as const
export const owner = { username: 'test-owner', role: 'admin' } as const
export const ratings = Object.fromEntries(Object.keys(chefWeights).map(k => [k, 5]))
export const pass: DecisionInput = { outcome: 'Pass', reason: 'Tested', next: 'Repeat' }
export const heat: ObservationInput = { section: 'process', stepId: 'heat', result: 'Pass', actual: '95', unit: '°C' }
export const safety: ObservationInput = {
  section: 'lots', result: 'Pass', actual: 'Test lot Q8', safety: {
    lots: true, diet: true, allergens: true, separation: true, time: '2 min', temperature: '95 °C',
  },
}

function formula() {
  return {
    ...blankFormula('S01', 'Test roll'), productId: 'F01', limits: '90+ °C', diet: 'Test', unitMg: 500_000,
    allergens: 'Wheat', geometry: '30 mm', design: 'Round', finish: 'Matte', packing: 'Box',
    holding: 'Chill', dispatch: 'No dispatch during practice', acceptance: 'Dry', portion: 'One',
    ingredients: [{ ...blankIngredient('m1'), material: 'Grain', quantity: 500 }],
    steps: [{ ...blankStep('heat'), action: 'Heat', endpoint: 'Firm', check: 'Internal probe',
      correction: 'Isolate', critical: true, target: '95 °C' }],
  }
}

export function fixture() {
  const book: TrialBook = { runs: [], reviews: [], releases: [] }
  const ctx: TrialContext = {
    actor: pilot, siteId: 'site-1', now: '2026-01-01T10:00:00Z', operationId: 'run-1',
    digest: text => createHash('sha256').update(text).digest('hex'), randomInt: min => min,
    drafts: [{ id: 'draft', revision: 1, formula: formula(), reason: 'Test', referenceId: 'guide', actor: 'test', at: '0' }],
    evidence: [],
  }
  let next = 1
  function save(change: TrialAction, actor: TrialContext['actor'] = pilot) {
    const applied = applyTrial(book, change, { ...ctx, actor, operationId: 'op-' + next++ })
    Object.assign(book, applied)
    return book.runs.at(-1)!
  }
  function observe(observation: ObservationInput, actor: TrialContext['actor'] = pilot, run = book.runs.at(-1)!) {
    return save({ action: 'recordObservation', runId: run.id, revision: run.revision, observation }, actor)
  }
  function close(decision: DecisionInput, actor: TrialContext['actor'] = pilot, run = book.runs.at(-1)!) {
    return save({ action: 'recordDecision', runId: run.id, revision: run.revision, decision }, actor)
  }
  return { book, ctx, save, observe, close }
}
export type Practice = ReturnType<typeof fixture>

export function start(stage: Stage = 'T01', branch: 'A' | 'B' = 'A'): TrialAction {
  return { action: 'startTrial', draftId: 'draft', draftRevision: 1, change: 'Test stage', stage, branch,
    load: stage === 'T06' ? 'Full load' : 'Control', comparisonId: stage === 'T03' ? 'blind' : undefined }
}

function photos(run: TrialRun): Evidence[] {
  return (['top', 'side', 'cut'] as const).map(angle => ({
    id: run.id + angle, runId: run.id, batchId: run.batchId, angle, ruler: true, type: 'image/jpeg',
    originalId: 'file-' + run.id + angle, source: 'fixture', actor: run.chef, at: '0', caption: angle,
  }))
}

export function tested(t: Practice, stage: Stage, branch: 'A' | 'B' = 'A') {
  const actor = stage === 'T07' ? quality : pilot
  if (stage === 'T03' && branch === 'B') t.ctx.drafts[0].formula.ingredients[0].material = 'Alternate grain'
  const run = t.save(start(stage, branch), actor)
  t.ctx.evidence.push(...photos(run))
  t.observe(heat, actor)
  t.observe(safety, owner)
  t.observe({ section: 'weighing', ingredientId: 'm1', actual: '500 mg', result: 'Recorded' }, actor)
  t.observe({ section: 'measurements', actual: 'Dry', result: 'Pass' }, actor)
  return t.observe({ section: 'assessment', actual: 'Rated', ratings, designPass: true, result: 'Pass' }, actor)
}

export function ready() {
  const t = fixture()
  for (let n = 1; n <= 8; n++) {
    const stage = n === 7 ? 'T06' : n === 8 ? 'T07' : 'T01'
    tested(t, stage)
    t.close({ ...pass, fullLoad: n === 7, unaided: n === 8 }, n === 8 ? quality : pilot)
  }
  const [selected, , full, independent] = t.book.runs.slice(4)
  const input: SopInput = {
    selectedId: selected.id, supportingIds: [full.id, independent.id], source: 'tested', notes: 'Practice',
    approvedPhotos: photos(selected).map(p => p.id), productionRevision: 0, reviewRevision: 0,
  }
  return { ...t, input }
}
