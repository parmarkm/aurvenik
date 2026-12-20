import type { Evidence } from '../trialTypes'
import type { TrialRun } from './types'

const views = ['top', 'side', 'cut'] as const

function eligibleViews(history: TrialRun[], evidence: Evidence[]) {
  const failed = new Set(history.flatMap(run => run.observations
    .filter(o => ['Fail', 'Critical failure', 'Clarification'].includes(o.result))
    .flatMap(o => o.photos ?? [])))
  const rejected = new Set(history.filter(r => r.decision && r.decision.outcome !== 'Pass').map(r => r.id))
  const excluded = new Set(evidence.filter(p => failed.has(p.id) || (p.runId && rejected.has(p.runId)))
    .map(photo => photo.originalId))
  return evidence.filter(photo => photo.type.startsWith('image/') && !excluded.has(photo.originalId))
}

// An accidental duplicate upload can be corrected by supplying a fresh view before the batch is locked.
export function photoChecks(runs: TrialRun[], records: Evidence[], selected?: string[], history = runs) {
  const evidence = eligibleViews(history, records)
  const blockers: string[] = []
  const used = new Map<string, string>()
  const valid: Evidence[] = []
  for (const run of runs) {
    const images = evidence.filter(e => e.runId === run.id && e.batchId === run.batchId)
    valid.push(...images.filter(e => !e.angle))
    for (const angle of views) {
      const label = run.version + ' · ' + angle
      const photos = images.filter(p => p.angle === angle && p.ruler)
      if (!photos.length) blockers.push(label + ' · add a view with ruler and batch ID.')
      const fresh = photos.filter(p => !used.has(p.originalId))
      if (photos.length && !fresh.length) blockers.push(label + ' · photo reused from ' + used.get(photos[0].originalId) + '.')
      for (const image of fresh) used.set(image.originalId, label)
      valid.push(...fresh)
    }
  }
  return selected ? [...blockers, ...approvedViews(valid, selected)] : blockers
}

function approvedViews(valid: Evidence[], selected: string[]) {
  const blockers: string[] = []
  const approved = valid.filter(p => selected.includes(p.id))
  if (approved.length !== selected.length) blockers.push('Choose distinct photos from these passing batches only.')
  for (const angle of views) {
    if (!approved.some(p => p.angle === angle)) blockers.push('Choose an approved ' + angle + ' view.')
  }
  return blockers
}
