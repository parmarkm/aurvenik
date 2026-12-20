import type { Evidence } from '../trialTypes'
import { photoChecks } from './photos'
import { readingBlockers } from './readings'
import { comparePortions } from './cost'
import { chefScore } from './score'
import type { ObservationInput } from './actions'
import type { TrialRun } from './types'

export function criticalFailure(run: TrialRun, item: ObservationInput) {
  if (item.result === 'Critical failure') return true
  if (item.safety && (!item.safety.lots || !item.safety.diet || !item.safety.allergens || !item.safety.separation)) return true
  return item.result === 'Fail' && (item.section === 'lots' ||
    run.formula.steps.some(step => step.id === item.stepId && step.critical))
}

export function canIssue(run: TrialRun) {
  return !run.decision && !run.observations.some(o => o.safety || criticalFailure(run, o))
}

export function lastStep(run: TrialRun, stepId: string) {
  return run.observations.findLast(row => row.section === 'process' && row.stepId === stepId && !row.worksheet)
}

export function tastingBlockers(run: TrialRun) {
  const blockers: string[] = []
  if (run.observations.some(row => criticalFailure(run, row))) {
    blockers.push('Critical failure. Isolate this batch, record disposition and start a fresh batch.')
  }
  if (run.decision && run.decision.outcome !== 'Pass') blockers.push('Batch closed without a pass.')
  const clearance = run.observations.findLastIndex(row => row.safety !== undefined)
  if (clearance < 0 || run.observations[clearance].result !== 'Pass') {
    blockers.push('Obtain safety clearance for lots, diet, allergens, separation, time and temperature.')
  }
  if (clearance >= 0 && run.observations.slice(clearance + 1).some(o => o.section === 'lots')) {
    blockers.push('Renew safety clearance after updating lots.')
  }
  for (const step of run.formula.steps.filter(s => s.critical)) {
    const latest = lastStep(run, step.id)
    if (latest?.result !== 'Pass') blockers.push('Pass critical check · ' + step.action)
    else if (clearance >= 0 && run.observations.indexOf(latest) > clearance) blockers.push('Renew clearance after ' + step.action)
  }
  return blockers
}

export function assessmentBlockers(run: TrialRun) {
  const blockers: string[] = []
  const assessment = run.observations.findLast(o => o.section === 'assessment' && !o.worksheet)
  const { total } = chefScore(assessment?.ratings ?? {})
  if (total === null) blockers.push('Complete all ten chef ratings.')
  else if (total < 85) blockers.push('Chef score below 85/100.')
  if (assessment && !['Recorded', 'Pass'].includes(assessment.result)) blockers.push('Resolve the failed chef assessment.')
  if (!assessment?.designPass) blockers.push('Confirm the design pass.')
  return blockers
}

function stageChecks(run: TrialRun) {
  const blockers: string[] = []
  if (run.stage === 'T07' && run.observations.some(o => o.result === 'Clarification')) {
    blockers.push('Correct the clarified step and repeat unaided in a fresh batch.')
  }
  const latest = run.observations.findLast(o => o.section === 'transport' && !o.worksheet)
  if (run.stage === 'T05' && latest?.result !== 'Pass') {
    blockers.push('Pass the holding and transport check.')
  }
  if (run.stage === 'T04') blockers.push(...comparePortions(run.formula.productId, run.sizes ?? []).blockers)
  if (run.stage === 'T03' && run.branch === 'B' && run.panel?.selection !== 'B') {
    blockers.push('Review the panel and explicitly choose B for a repeat.')
  }
  return blockers
}

export function passBlockers(run: TrialRun, evidence?: Evidence[]) {
  const blockers = [...tastingBlockers(run), ...assessmentBlockers(run), ...stageChecks(run)]
  for (const step of run.formula.steps) {
    if (!step.critical && lastStep(run, step.id)?.result !== 'Pass') blockers.push('Pass step · ' + step.action)
  }
  const output = run.observations.findLast(row => row.section === 'measurements' && !row.worksheet)
  if (!output || !['Recorded', 'Pass'].includes(output.result)) blockers.push('Complete measurements.')
  blockers.push(...readingBlockers(run))
  if (evidence) blockers.push(...photoChecks([run], evidence))
  return blockers
}
