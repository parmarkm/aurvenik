import type { ObservationInput } from './actions'
import { checkTarget } from './readings'
import { trialCost } from './cost'
import { ensure, requireReviewer, stamp } from './guards'
import { lastStep, tastingBlockers } from './safety'
import type { TrialContext, TrialRun } from './types'

function checkWorksheet(run: TrialRun, ctx: TrialContext, worksheet: NonNullable<ObservationInput['worksheet']>) {
  const pages = run.referenceId && ctx.worksheets?.(run.referenceId, run.formula.productId)
  const page = pages && pages.find(p => p.page === worksheet.page)
  ensure(page && page.section !== 'gtin', 'Choose a trial worksheet in the pinned guide.')
  const allowed = new Set(page.grids.flatMap(grid => grid.rows.flat().map(cell => cell.field).filter(Boolean)))
  const fields = Object.entries(worksheet.fields)
  ensure(fields.length > 0 && fields.every(([field]) => allowed.has(field)), 'Use only fields on this worksheet page.')
  for (const [field, value] of fields) {
    ensure(!/^n\/?a[\s.:—–-]*$/i.test(value), 'Explain N/A for field ' + field + '.')
  }
  if (page.section === 'panel' || page.section === 'taste') {
    const blockers = tastingBlockers(run)
    ensure(!blockers.length, blockers.join(' · '))
  }
}

function checkStep(run: TrialRun, input: ObservationInput) {
  if (!input.stepId) return
  const step = run.formula.steps.find(s => s.id === input.stepId)
  ensure(step, 'Choose a step in this trial.')
  if (input.result === 'Pass') {
    for (const dependency of step.after) {
      ensure(lastStep(run, dependency)?.result === 'Pass', 'Complete the prerequisite step first.')
    }
  }
}

function checkAssessment(run: TrialRun, input: ObservationInput, ctx: TrialContext) {
  if (input.safety) {
    requireReviewer(ctx.actor)
    ensure(input.section === 'lots' && !input.stepId && !input.worksheet, 'Record safety separately under Lots.')
    const { lots, diet, allergens, separation } = input.safety
    if (input.result === 'Pass') ensure(lots && diet && allergens && separation, 'Verify every safety check before clearance.')
    else ensure(['Fail', 'Critical failure'].includes(input.result), 'Record a safety pass or failure.')
  }
  if (input.ratings || input.designPass !== undefined) ensure(input.section === 'assessment', 'Use chef assessment for ratings.')
  if (input.section === 'panel' || input.section === 'assessment') {
    const blockers = tastingBlockers(run)
    ensure(!blockers.length, blockers.join(' · '))
  }
}

function checkEvidence(run: TrialRun, input: ObservationInput, ctx: TrialContext) {
  for (const id of input.photos ?? []) {
    const photo = ctx.evidence.find(p => p.id === id && p.runId === run.id && p.batchId === run.batchId)
    ensure(photo && (!photo.stepId || photo.stepId === input.stepId), 'Choose uploaded evidence from this batch and step.')
  }
  if (input.costs) {
    ensure(input.section === 'costs', 'Record costs in the costs section.')
    trialCost(input.costs)
  }
}

export function recordObservation(run: TrialRun, input: ObservationInput, ctx: TrialContext): TrialRun {
  if (!['Recorded', 'Pass'].includes(input.result)) ensure(input.correction, 'Give the reason and corrective action.')
  if (input.worksheet) {
    const { instance, page } = input.worksheet
    const prior = run.observations.some(o => o.worksheet?.page === page && o.worksheet.instance === instance)
    if (prior) ensure(input.correction, 'Include a reason for correcting this worksheet.')
    checkWorksheet(run, ctx, input.worksheet)
  }
  checkTarget(run, input)
  checkStep(run, input)
  checkAssessment(run, input, ctx)
  checkEvidence(run, input, ctx)
  const issues = input.safety && ctx.issues ? structuredClone(ctx.issues) : undefined
  const observation = { ...structuredClone(input), ...stamp(ctx), id: ctx.operationId, issues }
  return { ...run, observations: [...run.observations, observation] }
}
