import { plusDays } from './history'

export type DayPrice = { day: string; rate: number }

export function median(values: number[]) {
  const ordered = values.toSorted((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2
}

// A past invoice can only be judged against prices known before its date.
export function cyclePrices(daily: DayPrice[], today: string) {
  const history = daily.filter(p => p.day <= today && Number.isFinite(p.rate) && p.rate > 0)
    .sort((a, b) => a.day.localeCompare(b.day))
  const expensive: DayPrice[] = []
  let typicalPrice: number | undefined
  for (let i = 2; i < history.length; i++) {
    typicalPrice = median(history.slice(Math.max(0, i - 12), i).map(p => p.rate))
    if (history[i].rate * 100 >= typicalPrice * 115) expensive.push(history[i])
  }
  const latestPrice = history.at(-1)
  const lastExpensive = expensive.at(-1)
  const highPrice = !!latestPrice && lastExpensive === latestPrice
  return { history, expensive, latestPrice, highPrice, typicalPrice, lastExpensive }
}

export type Window = { start: string; end: string }

export function during({ start, end }: Window, day: string) {
  return day >= start && day <= end
}

export function monthOf(day: string) {
  const start = day.slice(0, 7) + '-01'
  const last = new Date(start)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  return { start, end: last.toISOString().slice(0, 10) }
}

export function months(today: string, until: string) {
  const result: Window[] = []
  for (let month = monthOf(today); month.start <= until; month = monthOf(plusDays(month.end, 1))) {
    result.push(month)
  }
  return result
}
