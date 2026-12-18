import type { DayRate } from './priceData'

// Use elapsed time on the horizontal axis, even when deliveries are irregular.
export function pricePlot(days: DayRate[]) {
  const start = Date.parse(days[0].day)
  const duration = Date.parse(days[days.length - 1].day) - start
  let low = days[0].rate
  let high = low
  for (const { rate } of days) {
    low = Math.min(low, rate)
    high = Math.max(high, rate)
  }
  const padding = Math.max((high - low) * 0.12, high * 0.02, 1)
  const bottom = Math.max(0, low - padding)
  const top = high + padding
  const points = days.map(({ day, rate }) => ({
    x: duration ? (Date.parse(day) - start) / duration * 100 : 50,
    y: (top - rate) / (top - bottom) * 100,
  }))
  const line = points.map(({ x, y }) => x + ',' + y).join(' ')
  return { points, line, ticks: [top, (top + bottom) / 2, bottom] }
}

export function nearestDay(points: { x: number }[], target: number) {
  let lo = 0
  let hi = points.length - 1
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (target > (points[mid].x + points[mid + 1].x) / 2) lo = mid + 1
    else hi = mid
  }
  return lo
}
