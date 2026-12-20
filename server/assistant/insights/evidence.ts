export type Signal = 'expired' | 'expiryToday' | 'transit' | 'requests' | 'pendingWaste' | 'shortages' | 'reviews'

export type Evidence = {
  source: string
  summary: string
  rows: string[]
  signals?: Partial<Record<Signal, number>>
}

export function evidence(source: string, summary: string, rows: string[]): Evidence {
  return { source, summary, rows }
}

export function inr(paise: number | bigint) {
  const value = BigInt(paise)
  const fraction = value % 100n
  return '₹' + (value / 100n).toLocaleString('en-IN') + (fraction ? '.' + String(fraction).padStart(2, '0') : '')
}

const dateTime = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
})

export function asOf(iso: string) {
  return dateTime.format(new Date(iso)) + ' IST'
}
