import { CircleAlert } from 'lucide-react'
import type { AdviceLine, AdviceRow } from '../../../shared/advice/types'
import type { MaterialNeed } from '../../../shared/inventory'
import { businessDate, money } from '../../format'
import { materialQuantity } from '../../materials/stockAction'

function Shortages({ heading, needs }: { heading: string; needs: MaterialNeed[] }) {
  if (!needs.length) return null
  return <div className="advice-shortages">
    <h4><CircleAlert size={16}/>{heading}</h4>
    <ul>{needs.map(({ name, kind, quantity }) =>
      <li key={kind + name}>{name} · {materialQuantity(quantity, kind)} short</li>)}</ul>
  </div>
}

function Line({ item }: { item: AdviceLine }) {
  const amount = (n: number) => materialQuantity(n, item.kind)
  return <li>
    <div><strong>{item.name}</strong><small>{amount(item.quantity)} needed · {amount(item.available)} available</small>
      {!!item.committed && <small>{amount(item.committed)} projected for other needs</small>}
    </div>
    <div>{item.cost !== undefined ? money(item.cost) : 'Unpriced'}
      {item.invoiceDate && <small>{businessDate(item.invoiceDate)}</small>}
    </div>
  </li>
}

export function Materials({ row }: { row: AdviceRow }) {
  const gaps = row.lines.filter(line => line.short > 0).map(line => ({ ...line, quantity: line.short }))
  return <>
    <Shortages heading="Short across pending plans" needs={row.pendingShortages ?? []}/>
    <Shortages heading="Short for the new quantity" needs={gaps}/>
    {!!row.lines.length && <details className="advice-materials">
      <summary className="workspace-disclosure">
        Materials for {row.quantity} · {row.cost === undefined ? 'Cost incomplete' : money(row.cost) + ' estimated'}
      </summary>
      <p>Existing plans and café demand take priority over new batches. Projected use does not reserve stock.</p>
      <ul>{row.lines.map(item => <Line key={item.kind + item.name} item={item}/>)}</ul>
      {row.mode === 'made-to-order' && <p>Each serving is budgeted separately, rounded up to whole grams.</p>}
      <p>Estimated from the latest invoice prices before tax. Excludes labour and overhead.</p>
    </details>}
  </>
}
