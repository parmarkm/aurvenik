import { periodKey, type PlanningPeriod } from './calendar'
import { demandFactor } from './cycleDemand'
import { cyclePrices, during, monthOf, months, type DayPrice, type Window } from './cycleHistory'
import { plusDays } from './history'

export type CycleInput = {
  today: string; horizon: number; periods: PlanningPeriod[]
  usage: Map<string, number>; sold: Map<string, number>; stockouts: string[]; prices: DayPrice[]; since?: string
}

export type CycleContext = Window & {
  name: string; type: 'festival' | 'season' | 'month'
  factor: number; previousPeriods: number; demandSamples: number
  stockouts: number; expensiveDays: number; lastStockout?: string; lastExpensive?: DayPrice
}

export type CycleSignals = {
  lastStockout?: string; lastExpensive?: DayPrice; latestPrice?: DayPrice; typicalPrice?: number
  highPrice: boolean; contexts: CycleContext[]; factorFor: (day: string) => number
}

function observations(input: CycleInput) {
  const { today, stockouts, prices, usage, sold, since } = input
  const { history, expensive, ...summary } = cyclePrices(prices, today)
  const shortage = new Set(stockouts.filter(day => day <= today).sort())
  const dates = new Set([...usage.keys(), ...sold.keys(), ...shortage, ...history.map(row => row.day)])
  const observed = [...dates].filter(day => day <= today).sort()
  return { usage, sold, stockouts: shortage, expensive, summary, observed, since: since ?? observed[0] }
}

type History = ReturnType<typeof observations>
type Period = Pick<CycleContext, 'name' | 'type' | 'start' | 'end'>

function context(current: Period, previous: Window[], history: History): CycleContext {
  const observed = previous.filter(range => history.observed.some(day => during(range, day)))
  const included = (day: string) => observed.some(range => during(range, day))
  const shortages = [...history.stockouts].filter(included)
  const highs = history.expensive.filter(price => included(price.day))
  const { name, type, start, end } = current
  return {
    name, type, start, end, previousPeriods: observed.length, stockouts: shortages.length, expensiveDays: highs.length,
    lastStockout: shortages.at(-1), lastExpensive: highs.at(-1),
    ...demandFactor(history, observed, !!shortages.length),
  }
}

function namedContexts({ periods, today }: CycleInput, until: string, history: History) {
  const prior = new Map<string, Window[]>()
  for (const period of periods) {
    if (period.end >= today) continue
    const key = periodKey(period)
    const windows = prior.get(key) ?? []
    windows.push(period)
    prior.set(key, windows)
  }
  return periods.filter(p => p.start <= until && p.end >= today).map(period => {
    const matches = prior.get(periodKey(period))?.filter(p => p.end < period.start) ?? []
    return context(period, matches, history)
  })
}

const monthName = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })

function monthContexts(today: string, until: string, history: History) {
  if (!history.observed.length) return []
  const years = new Set(history.observed.map(day => day.slice(0, 4)))
  return months(today, until).flatMap(({ start, end }) => {
    const previous = [...years].filter(year => year < start.slice(0, 4))
      .map(year => monthOf(year + start.slice(4))).filter(range => range.end < today)
    if (!previous.length) return []
    const month = context({ start, end, type: 'month', name: monthName.format(new Date(start)) }, previous, history)
    return month.demandSamples || month.stockouts || month.expensiveDays ? [month] : []
  })
}

// A specific event takes precedence. Coincident effects are never compounded.
function effect(contexts: CycleContext[], day: string) {
  const active = contexts.filter(period => during(period, day))
  const floor = active.some(period => period.stockouts) ? 1 : 0
  for (const type of ['festival', 'season', 'month']) {
    const matches = active.filter(period => period.type === type && period.demandSamples)
    if (matches.length) return Math.max(floor, ...matches.map(period => period.factor))
  }
  return 1
}

export function cycleSignals(input: CycleInput): CycleSignals {
  const { today, horizon } = input
  const until = plusDays(today, horizon)
  const history = observations(input)
  const contexts = [...namedContexts(input, until, history), ...monthContexts(today, until, history)]
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))
  return {
    ...history.summary, lastStockout: [...history.stockouts].at(-1), contexts,
    factorFor: day => day < today || day > until ? 1 : effect(contexts, day),
  }
}
