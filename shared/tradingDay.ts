const ist = 330 * 60_000
const dayLength = 86_400_000

export function shiftDay(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * dayLength).toISOString().slice(0, 10)
}

function boundary(day: string, cutoff: string) {
  return new Date(day + 'T' + cutoff + ':00+05:30').toISOString()
}

export function dayWindow(day: string, cutoff: string, endCutoff = cutoff) {
  return {
    day, cutoff, ...(endCutoff !== cutoff && { endCutoff }),
    start: boundary(day, cutoff),
    end: boundary(shiftDay(day, 1), endCutoff),
  }
}

// Resolve each end independently. A change of cutoff can shorten or lengthen one trading day.
export function tradingWindow(now: Date, rule: string | ((date: string) => string), previous = false) {
  const cutoff = typeof rule === 'string' ? () => rule : rule
  const date = new Date(now.getTime() + ist).toISOString().slice(0, 10)
  const before = now.toISOString() < boundary(date, cutoff(date))
  const day = shiftDay(date, (before ? -1 : 0) - (previous ? 1 : 0))
  return dayWindow(day, cutoff(day), cutoff(shiftDay(day, 1)))
}
