import { money } from '../format'
import { initialSearch } from './StockTable'
import type { StockRow, StockLot, Selection } from './stockBook'

type Props = { rows: StockRow[]; lots: StockLot[]; query: Selection; update: (query: Selection) => void }

export function StockSummary({ rows, lots, query, update }: Props) {
  const entries = [
    ['available', 'In stock', rows.filter(row => (row.balance?.available ?? 0) > 0).length],
    ['low', 'Low stock', rows.filter(row => row.low).length],
    ['expired', 'Expired stock', rows.filter(row => row.balance?.expired).length],
  ] as const
  const value = lots.reduce((sum, lot) => sum + lot.value, 0)
  return <section className="workspace-card stock-summary" aria-label="Stock overview">
    {entries.map(([filter, label, count]) =>
      <button key={filter} aria-pressed={query.filter === filter}
        onClick={() => update(query.filter === filter ? initialSearch : { ...initialSearch, filter })}>
        {label}<strong data-alert={filter !== 'available' && count > 0}>{count} <small>{count === 1 ? 'item' : 'items'}</small></strong>
      </button>)}
    <div>Billed stock on hand<strong>{money(value)} <small>excl. tax</small></strong></div>
  </section>
}
