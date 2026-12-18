import { median, type Window } from './cycleHistory'
import { plusDays } from './history'

type Daily = Map<string, number>
type History = { usage: Daily; sold: Daily; stockouts: Set<string>; since?: string }

function dailyAverage(series: Daily, range: Window, exclude?: Set<string>) {
  let quantity = 0
  let active = 0
  let days = 0
  for (let day = range.start; day <= range.end; day = plusDays(day, 1)) {
    if (exclude?.has(day)) continue
    days++
    const amount = series.get(day) ?? 0
    if (amount > 0) {
      quantity += amount
      active++
    }
  }
  return { active, days, average: days ? quantity / days : 0 }
}

function ratio(series: Daily, range: Window, { since, stockouts }: History) {
  if (!series.size) return
  const before = plusDays(range.start, -28)
  const start = since && since > before ? since : before
  const baseline = dailyAverage(series, { start, end: plusDays(range.start, -1) }, stockouts)
  if (baseline.days < 14 || baseline.active < 4) return
  // Actual sales on a day that ran out are a lower bound on demand.
  const period = dailyAverage(series, range)
  if (!period.active) return
  const change = period.average / baseline.average
  // A quiet day, a short festival or mostly missing records cannot justify buying less.
  const expectedDays = baseline.active / baseline.days * period.days
  if (change < 1 && (period.days < 7 || period.active < Math.max(3, expectedDays / 2))) return
  return Math.min(2, Math.max(0.5, change))
}

function periodChange(history: History, range: Window) {
  // Production and the sales it supplies describe the same demand. Never add the quantities.
  const usage = ratio(history.usage, range, history)
  const sales = ratio(history.sold, range, history)
  if (usage === undefined) return sales
  return sales === undefined ? usage : (usage + sales) / 2
}

export function demandFactor(history: History, windows: Window[], hadStockout: boolean) {
  const changes = windows.map(range => periodChange(history, range)).filter(value => value !== undefined)
  const demandSamples = changes.length
  if (!demandSamples) return { factor: 1, demandSamples }
  // One neutral observation damps the first few comparisons. Keep the effect bounded.
  const estimate = (1 + median(changes) * demandSamples) / (1 + demandSamples)
  const limited = Math.min(1.5, Math.max(hadStockout ? 1 : 0.7, estimate))
  return { factor: Math.round(limited * 100) / 100, demandSamples }
}
