import { median } from '../planning/cycleHistory'

export type ForecastDay = {
  day: string
  capturedAt: string
  base: number
  forecast: number
  suggested: number
  planned: number
  produced: number
  sold: number
  waste: number
  constrained: boolean
  trading: boolean
  late: boolean
  event: boolean
}

export type Learning = {
  base: number
  expected: number
  adjustment: number
  samples: number
  validation?: { baseline: number; proposed: number }
  meanError?: number
  baseError?: number
  history: ForecastDay[]
}

export function exclusion(day: ForecastDay): 'late' | 'constrained' | 'closed' | 'event' | undefined {
  if (day.late) return 'late'
  if (day.constrained) return 'constrained'
  if (!day.trading) return 'closed'
  if (day.event) return 'event'
}

type Estimate = (day: ForecastDay) => number

function meanAbsoluteError(days: ForecastDay[], estimate: Estimate) {
  return days.reduce((total, row) => total + Math.abs(row.sold - estimate(row)), 0) / days.length
}

// Keep whole units and never adjust a day's original estimate by more than one fifth.
function bounded(base: number, bias: number) {
  const limit = Math.floor(base / 5)
  return Math.max(-limit, Math.min(limit, bias)) || 0
}

// Fit against the original baseline, never the previously adjusted forecast.
// The newest three eligible days test the proposal without contributing to its size.
function validatedAdjustment(base: number, days: ForecastDay[]) {
  if (days.length < 7 || base < 5) return { adjustment: 0 }
  const validation = days.slice(0, 3)
  const training = days.slice(3)
  const bias = Math.trunc(median(training.map(day => day.sold - day.base)))
  const proposed = meanAbsoluteError(validation, day => day.base + bounded(day.base, bias))
  const baseline = meanAbsoluteError(validation, day => day.base)
  return { adjustment: proposed < baseline ? bounded(base, bias) : 0, validation: { baseline, proposed } }
}

// Caller supplies one record per captured day in the previous 28 calendar days.
export function learnForecast(base: number, history: ForecastDay[], event: boolean): Learning {
  const latest = history.toSorted((a, b) => b.day.localeCompare(a.day))
  const eligible = latest.filter(day => !exclusion(day))
  const change = event ? { adjustment: 0 } : validatedAdjustment(base, eligible)
  const result = { base, ...change, expected: base + change.adjustment, samples: eligible.length, history: latest }
  if (!eligible.length) return result
  return {
    ...result,
    meanError: meanAbsoluteError(eligible, day => day.forecast),
    baseError: meanAbsoluteError(eligible, day => day.base),
  }
}
