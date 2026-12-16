import type { ShortageTotals } from '../../shared/shortages'

export function shortageLabels(totals?: ShortageTotals) {
  const labels: string[] = []
  if (!totals) return labels
  for (const location of ['bakery', 'outlet'] as const) {
    const name = location === 'bakery' ? 'Bakery' : 'Outlet'
    const { pending, missing } = totals[location]
    if (pending) labels.push(name + ' · ' + pending + ' short, awaiting review')
    if (missing) labels.push(name + ' · ' + missing + ' confirmed missing')
  }
  return labels
}
