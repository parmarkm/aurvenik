import type { ClosingInput, ClosingStock } from '../../shared/closing'

export type Counts = Record<string, Partial<Record<'bakery' | 'outlet', number>>>
type Props = { stock: ClosingStock[]; counts: Counts; change?: (batch: number, location: 'bakery' | 'outlet', value?: number) => void }

export function CloseCounts({ stock, counts, change }: Props) {
  if (!stock.length) return <p>No batches to count.</p>
  return <div className="workspace-table-scroll close-scroll" role="region" aria-label="Batch counts" tabIndex={0}><table className="workspace-table">
    <thead><tr>{['Batch', 'Produced', 'Sold to date', 'In transit', 'Waste approved', 'Waste pending', 'Reserved', 'Bakery', 'Outlet'].map(label =>
      <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{stock.map(row => <tr key={row.batch}>
      <th scope="row">{row.name} · #{row.batch}</th>
      <td>{row.produced}</td><td>{row.sold}</td><td>{row.transit}</td><td>{row.waste}</td><td>{row.pendingWaste}</td><td>{row.reserved}</td>
      {(['bakery', 'outlet'] as const).map(location => {
        const count = counts[row.batch]?.[location]
        return <td key={location}>
          <span>Expected {row[location]}</span>
          {!!row.shortages?.[location].pending && <span>{row.shortages[location].pending} on hold</span>}
          {!!row.shortages?.[location].missing && <span>{row.shortages[location].missing} confirmed missing</span>}
          {change ? <input className="workspace-control" aria-label={location + ' count for batch ' + row.batch} type="number" min="0" max="1000000" step="1"
            required value={count ?? ''} onChange={event => change(row.batch, location, event.target.value === '' ? undefined : event.target.valueAsNumber)}/>
            : <span>Counted {count}</span>}
          {count !== undefined && count !== row[location] && <strong className="close-variance">
            {count < row[location] ? 'Short ' + (row[location] - count) : 'Over ' + (count - row[location])}
          </strong>}
        </td>
      })}
    </tr>)}</tbody>
  </table></div>
}
export function completeCounts(stock: ClosingStock[], counts: Counts): ClosingInput['counts'] | undefined {
  const result: ClosingInput['counts'] = {}
  for (const { batch } of stock) {
    const { bakery, outlet } = counts[batch] ?? {}
    if (bakery === undefined || outlet === undefined) return
    result[batch] = { bakery, outlet }
  }
  return result
}
