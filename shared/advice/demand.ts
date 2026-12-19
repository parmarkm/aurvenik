import { periodKey, type PlanningPeriod } from '../planning/calendar'
import { demandFactor } from '../planning/cycleDemand'
import { during } from '../planning/cycleHistory'
import { elapsed, plusDays } from '../planning/history'

export type SalesDay = { day: string; quantity: number }
export type Demand = {
  expected: number
  soldToday: number
  recent: number
  previous: number
  days: number
  sellingDays: number
  weekday?: number
  event?: { name: string; type: 'festival' | 'season'; average: number; days: number }
  confidence: 'low' | 'medium' | 'high'
}

function dailySales(today: string, history: SalesDay[], firstTradingDay?: string) {
  const sold = new Map<string, number>()
  let since = firstTradingDay ?? today
  for (const { day, quantity } of history) {
    if (day > today || (firstTradingDay && day < firstTradingDay)) continue
    if (!Number.isFinite(quantity) || quantity < 0) continue
    if (day < since) since = day
    sold.set(day, (sold.get(day) ?? 0) + quantity)
  }
  return { sold, since }
}

type Series = ReturnType<typeof dailySales>

function average(days: number[]) {
  return days.length ? days.reduce((sum, units) => sum + units, 0) / days.length : 0
}

// Missing sales count as zero only within the observed calendar. Exclude today’s partial shift.
function baseline(today: string, { sold, since }: Series) {
  const days = Math.max(0, Math.min(28, elapsed(since, today)))
  const values = Array.from({ length: days }, (_, i) => sold.get(plusDays(today, -1 - i)) ?? 0)
  const sellingDays = values.filter(value => value > 0).length
  const recent = average(values.slice(0, 7))
  const previous = average(values.slice(7, 14))
  const trend = (recent + average(values)) / 2
  const sameDays = values.filter((_, i) => (i + 1) % 7 === 0)
  const evidence = { days, sellingDays, recent, previous }
  if (sameDays.length < 2) return { units: trend, evidence }
  const weekday = average(sameDays)
  return { units: (trend + weekday) / 2, evidence: { ...evidence, weekday } }
}

function priorAverage(periods: PlanningPeriod[], sold: Series['sold']) {
  let days = 0
  let quantity = 0
  for (const { start, end } of periods) {
    days += elapsed(start, end) + 1
    for (let day = start; day <= end; day = plusDays(day, 1)) quantity += sold.get(day) ?? 0
  }
  return { average: quantity / days, days }
}

// Keep the same comparable periods and bounded adjustment as ingredient planning.
// Only one active period can adjust demand, with festivals taking precedence over seasons.
function calendarEffect(today: string, periods: PlanningPeriod[], series: Series) {
  const inputs = { ...series, usage: new Map<string, number>(), stockouts: new Set<string>() }
  const active = periods.filter(period => during(period, today)).sort((a, b) =>
    a.type.localeCompare(b.type) || b.start.localeCompare(a.start) || periodKey(a).localeCompare(periodKey(b)))
  for (const current of active) {
    const key = periodKey(current)
    const comparable = periods.filter(p => p.end < current.start && periodKey(p) === key
      && demandFactor(inputs, [p], false).demandSamples)
    if (!comparable.length) continue
    const { factor } = demandFactor(inputs, comparable, false)
    const event = { name: current.name, type: current.type, ...priorAverage(comparable, series.sold) }
    return { factor, event }
  }
}

// Confidence describes sample coverage, not a probability of meeting the target.
function confidence(days: number, sellingDays: number): Demand['confidence'] {
  if (days === 28 && sellingDays >= 14) return 'high'
  if (days >= 7 && sellingDays >= 3) return 'medium'
  return 'low'
}

export function estimateDemand(
  today: string, history: SalesDay[], periods: PlanningPeriod[], firstTradingDay?: string,
): Demand {
  const series = dailySales(today, history, firstTradingDay)
  const { units, evidence } = baseline(today, series)
  const effect = calendarEffect(today, periods, series)
  return {
    ...evidence, expected: Math.round(units * (effect?.factor ?? 1)),
    soldToday: series.sold.get(today) ?? 0,
    confidence: confidence(evidence.days, evidence.sellingDays),
    ...(effect && { event: effect.event }),
  }
}
