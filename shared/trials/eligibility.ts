import { trialBlockers } from '../formula'
import type { Evidence } from '../trialTypes'
import type { SopInput } from './actions'
import { photoChecks } from './photos'
import { passBlockers } from './safety'
import type { TrialBook, TrialRun } from './types'

function methodChecks(run: TrialRun) {
  const { formula } = run
  const blockers = trialBlockers(formula)
  for (const key of ['allergens', 'geometry', 'design', 'finish', 'acceptance', 'packing', 'holding', 'dispatch'] as const) {
    if (!formula[key]) blockers.push('Complete ' + key + ' in a new candidate and retest.')
  }
  for (const step of formula.steps) {
    for (const key of ['endpoint', 'check', 'correction'] as const) {
      if (!step[key]) blockers.push(step.action + ' · add ' + key + ' and retest.')
    }
  }
  return blockers
}

function agreement(selected: TrialRun, runs: TrialRun[]) {
  const blockers: string[] = []
  if (runs.length !== 3 || new Set(runs.map(r => r.batchId)).size !== 3) {
    blockers.push('Choose three distinct physical batches.')
  }
  for (const run of runs) {
    if (run.sku !== selected.sku || run.specHash !== selected.specHash) {
      blockers.push(run.version + ' · different specification, variant or branch.')
    }
    if (run.decision?.outcome !== 'Pass' || run.decision.operator !== run.chef || !run.decision.snapshot) {
      blockers.push(run.version + ' · a signed passing decision is required.')
    }
    for (const issue of passBlockers(run)) blockers.push(run.version + ' · ' + issue)
  }
  const full = runs.find(r => r.stage === 'T06' && r.load === r.formula.loads.at(-1) && r.decision?.fullLoad)
  if (!full) blockers.push('Add a confirmed T06 at the full approved load.')
  const independent = runs.some(r => r.stage === 'T07' && r.decision?.unaided &&
    runs.every(other => other.id === r.id || other.chef !== r.chef))
  if (!independent) blockers.push('Add T07 by a different chef, unaided.')
  return blockers
}

function documents(input: SopInput, evidence: Evidence[]) {
  const blockers: string[] = []
  if (input.source !== 'tested' && !input.notes) blockers.push('Document reconciliation with the tested instructions.')
  const pdf = evidence.find(e => e.id === input.attachmentId && e.type === 'application/pdf' && !e.runId)
  if (input.source === 'attachment' && !pdf) blockers.push('Choose the existing SOP PDF from this site.')
  if (input.source !== 'attachment' && input.attachmentId) blockers.push('Use Attach existing SOP to reconcile an attachment.')
  return blockers
}

export function prepareSop(book: TrialBook, input: SopInput, evidence: Evidence[]) {
  const selected = book.runs.find(r => r.id === input.selectedId)
  if (!selected) return ['Select the exact trial to publish.']
  const sameSite = book.runs.filter(r => r.siteId === selected.siteId)
  const ids = [selected.id, ...input.supportingIds]
  const runs = sameSite.filter(r => ids.includes(r.id))
  const blockers = [
    ...agreement(selected, runs), ...methodChecks(selected),
    ...photoChecks(runs, evidence, input.approvedPhotos, book.runs), ...documents(input, evidence),
  ]
  if (selected.branch === 'B' && runs.some(run => !run.selectionId || run.selectionId !== selected.selectionId)) {
    blockers.push('Select B after a qualifying panel before three confirmation batches.')
  }
  return blockers
}
