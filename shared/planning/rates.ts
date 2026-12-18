import { elapsed, plusDays, type History } from './history'

function sum(series: Map<string, number>, first: string, last: string) {
  let total = 0
  for (const [day, quantity] of series) {
    if (day >= first && day <= last) total += quantity
  }
  return total
}

function trend(series: Map<string, number>, today: string, age: number) {
  const recent = sum(series, plusDays(today, -6), today) / Math.max(1, Math.min(age, 7))
  const prior = age >= 14 ? sum(series, plusDays(today, -27), plusDays(today, -7)) / Math.min(age - 7, 21) : undefined
  return { recent, prior, rate: prior === undefined ? recent : recent * 0.7 + prior * 0.3 }
}

// Never add sales on top of consumption. A loaf sold can represent flour already booked when baking.
function combine(usage: number, sold: number) {
  if (!usage || !sold) return usage || sold
  return usage * 0.7 + sold * 0.3
}

export function rates(history: History, today: string) {
  const first = [...history.changes.keys(), ...history.sold.keys()].sort()[0]
  const age = first ? elapsed(first, today) + 1 : 0
  const usage = trend(history.usage, today, age)
  const sold = trend(history.sold, today, age)
  const rate = combine(usage.rate, sold.rate)
  const start = plusDays(today, -27)
  const used = sum(history.usage, start, today)
  const waste = sum(history.disposal, start, today)
  const lossShare = waste ? waste / (waste + used) : 0
  const samples = [...history.usage].filter(([day, value]) => day >= start && value > 0).length
  return { first, usage, sold, rate, waste, lossShare, samples }
}

export function requirements(history: History, dates: string[], base: number, factorFor: (day: string) => number) {
  return dates.map((day, index) => {
    const alreadyUsed = index === 0 ? history.usage.get(day) ?? 0 : 0
    const remaining = Math.max(0, base * factorFor(day) - alreadyUsed)
    return Math.max(remaining, history.plans.get(day) ?? 0)
  })
}
