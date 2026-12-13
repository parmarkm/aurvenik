const ist = 330 * 60_000
const day = 86_400_000

export function tradingWindow(now: Date, cutoff: string, previous = false) {
  const [hours, minutes] = cutoff.split(':').map(Number)
  const offset = ist - (hours * 60 + minutes) * 60_000
  const start = Math.floor((now.getTime() + offset) / day) * day - (previous ? day : 0)
  return {
    day: new Date(start).toISOString().slice(0, 10),
    start: new Date(start - offset).toISOString(),
    end: new Date(start - offset + day).toISOString(),
  }
}
