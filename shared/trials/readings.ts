import type { Formula } from '../formula'
import type { ObservationInput } from './actions'
import { ensure } from './guards'
import type { Observation, TrialRun } from './types'

export function programmeTargets({ programme: p }: Formula) {
  const rows: { id: string; label: string }[] = []
  if (p.proofer !== 'Off') {
    rows.push({ id: 'proof', label: ['Proof', p.proofTemperature, p.proofTime, p.proof].filter(Boolean).join(' · ') })
  }
  if (p.oven === 'Off') return rows
  if (p.preheat) rows.push({ id: 'preheat', label: 'Preheat · ' + p.preheat })
  p.stages.forEach((stage, i) => {
    const title = 'Stage ' + (i + 1) + ' · ' + stage.component
    if (stage.preheat) rows.push({ id: 'preheat:' + stage.id, label: title + ' · Preheat ' + stage.preheat })
    const time = stage.min + '–' + stage.max + ' min'
    const values = [title, stage.temperature + ' °C', time, 'Fan ' + stage.fan, 'Steam ' + stage.steam]
    rows.push({ id: 'stage:' + stage.id, label: values.join(' · ') })
  })
  return rows
}

export function checkTarget(run: TrialRun, item: ObservationInput) {
  if (item.ingredientId) {
    const ingredient = run.formula.ingredients.find(line => line.id === item.ingredientId)
    ensure(ingredient && item.section === 'weighing' && !item.worksheet, 'Choose a weighing line in this trial.')
  }
  if (item.programmeId) {
    const target = programmeTargets(run.formula).find(t => t.id === item.programmeId)
    ensure(target && item.section === 'process' && !item.worksheet, 'Choose a programme target in this trial.')
  }
}

function measured(item?: Observation) {
  return item && ['Pass', 'Recorded'].includes(item.result) && /\d/.test(item.actual)
}

export function readingBlockers(run: TrialRun) {
  const blockers: string[] = []
  for (const ingredient of run.formula.ingredients) {
    const last = run.observations.findLast(o => o.ingredientId === ingredient.id)
    if (!measured(last)) blockers.push('Record actual quantity · ' + ingredient.component + ' · ' + ingredient.material)
  }
  for (const target of programmeTargets(run.formula)) {
    const last = run.observations.findLast(o => o.programmeId === target.id)
    if (!measured(last)) blockers.push('Record actual reading · ' + target.label)
  }
  return blockers
}
