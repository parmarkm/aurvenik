import { Settings2 } from 'lucide-react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { Outlook } from '../../../shared/planning/forecast'
import { businessDate } from '../../format'
import { materialQuantity } from '../stockAction'
import type { Workspace } from '../useStockWorkspace'
import { draftIndent } from './routeAlert'
import { SupplierComparison } from './SupplierComparison'
import { Patterns, Trends, Week } from './Signals'

export type Detail = { item: MaterialItem; row: Outlook; nav: Workspace; today: string }
type Props = Pick<Detail, 'row' | 'item'>
const days = (value: number) => value + (value === 1 ? ' day' : ' days')

function Advice({ row, item }: Props) {
  const { plan, rules, horizon, trend } = row
  const format = (n: number) => materialQuantity(n, item.kind)
  if (plan.covered) return <p>Follow up on existing requests or orders. Confirm delivery before buying again.</p>
  if (plan.split) return <p>Split this quantity into smaller requests before purchasing.</p>
  if (!plan.quantity) return <p>{trend.rate
    ? 'No additional purchase suggested over the next ' + days(horizon) + '.'
    : 'Check the stock count and planned batches. No reliable daily rate yet.'}</p>
  if (!plan.receiveBy) return <p>Review a top-up of {format(plan.quantity)} to meet the reorder level. No consumption estimate yet.</p>
  return <p>
    {plan.late ? 'Expedite delivery. ' : 'Just in time · '}Aim to receive <strong>{format(plan.quantity)}</strong> by{' '}
    <strong>{businessDate(plan.receiveBy)}</strong> for demand through {businessDate(plan.through!)}.
    {plan.late && ' The usual ' + days(rules.lead) + ' may be too slow.'}
  </p>
}

function Shelf({ row, item }: Props) {
  const { rules, trend, firstLoss, expiring, undated } = row
  const format = (n: number) => materialQuantity(Math.ceil(n), item.kind)
  return <section>
    <h4>Waste and shelf life</h4>
    {row.expired > 0 && <p data-alert>{format(row.expired)} already expired and excluded from available stock.</p>}
    {firstLoss && <p data-alert>Use dated stock first. Up to {format(expiring)} may expire unused from {businessDate(firstLoss)}.</p>}
    <p>{format(trend.waste)} discarded in 28 days
      {trend.waste > 0 && ' · ' + Math.round(trend.lossShare * 100) + '% of use and waste'}</p>
    {rules.reduced < rules.cover && <p>Waste shortened cover from {days(rules.cover)} to {days(rules.reduced)}.</p>}
    <p>{rules.life ? days(rules.life) + ' shelf life' + (item.shelfLifeDays ? ' set' : ' estimated from receipts') :
      'Shelf life unknown'} · Plan for {days(rules.cycle)} of demand + {days(rules.usableBuffer)} buffer.</p>
    {undated > 0 && <p>Check expiry on {format(undated)} with no recorded date.</p>}
  </section>
}

function Pipeline({ row, item }: Props) {
  const { pending, rules, plan } = row
  const format = (n: number) => materialQuantity(n, item.kind)
  return <section>
    <h4>Delivery timing</h4>
    <p>{days(rules.lead)} lead time · {rules.leadSource}</p>
    {plan.low && item.reorderLevel !== undefined && <p>At or below the {format(item.reorderLevel)} reorder level.</p>}
    {pending.ordered > 0 && <p>{format(pending.ordered)} on order. Dated deliveries use the requested arrival date.</p>}
    {pending.indented > 0 && <p>Open requests · {format(pending.indented)}</p>}
    {pending.overdue > 0 && <p data-alert>Overdue · {format(pending.overdue)}</p>}
    {pending.undated > 0 && <p>No delivery date · {format(pending.undated)}</p>}
    {!!(pending.indented + pending.overdue + pending.undated) &&
      <p>Requests and unconfirmed deliveries reduce the buying suggestion. They cannot prevent a shortage alert.</p>}
  </section>
}

function Actions({ item, row, nav, today }: Detail) {
  return <div className="material-tools">
    {!!row.plan.quantity && !row.plan.split &&
      <button className="primary" onClick={() => draftIndent([row], today, nav)}>Draft indent</button>}
    {!!(row.pending.ordered || row.pending.indented) &&
      <button className="secondary" onClick={() => nav.purchasing({ startTab: row.pending.ordered ? 'order' : 'indent' })}>Check purchasing</button>}
    <button className="secondary" onClick={() => nav.edit({ item })}><Settings2 size={16}/>Edit material</button>
    <button className="secondary" onClick={() => nav.prices({ item: row.code })}>Price movement</button>
    <button className="secondary" onClick={() => nav.view(item)}>View stock</button>
  </div>
}

export function AlertDetails(props: Detail) {
  const { item, row, nav } = props
  return <div className="forecast-detail">
    <div className="forecast-advice"><Advice {...props}/></div>
    <Actions {...props}/>
    <div className="forecast-evidence">
      <Trends {...props}/><Week {...props}/><Shelf {...props}/><Pipeline {...props}/><Patterns {...props}/>
    </div>
    <SupplierComparison options={row.suppliers} quantity={row.plan.quantity} item={item} open={nav.suppliers}/>
    {row.plan.quantity > 0 && !row.suppliers.length && <p>Register the supplier and add a quote or invoice to compare costs and credit.</p>}
  </div>
}
