import { remainingOrderLines } from '../../shared/procurement'
import { applicableSpec, fromLegacy, type SupplyChange, type SupplyDelivery, type SupplyEntry,
  type SupplySpec, type TrialClose, type TrialIssue } from '../../shared/supply'
import { businessDate } from '../format'
import { Invoice } from './Invoice'
import { Figures, price } from './Figures'
import type { View } from './model'

export function Defaults({ view, spec }: { view: View; spec: SupplySpec }) {
  const amount = (n: number) => view.quantity(spec.code, n)
  return <>
    <p><strong>{spec.grade}</strong> · {spec.condition} · Effective {businessDate(spec.effective)}</p>
    <Figures values={{
      Recovery: spec.recoveryBps / 100 + '%', Allowance: spec.allowanceBps / 100 + '%',
      Reserve: amount(spec.reserve), Pack: amount(spec.pack),
      'Per pack': spec.packPrice !== undefined ? price(spec.packPrice) : 'No price',
    }}/>
    {spec.allergens && <p>Allergens · {spec.allergens}</p>}
    {spec.substitute && <p>Alternative for review · {spec.substitute} · {view.items.get(spec.substitute)?.name}</p>}
    {spec.hsn && <p>HSN · {spec.hsn}</p>}
    {spec.taxBps !== undefined && <p>Expected tax · {spec.taxBps / 100}%</p>}
  </>
}

type DeliveryProps = { view: View; delivery: SupplyDelivery; entry?: SupplyEntry }

function Order({ view, delivery }: DeliveryProps) {
  if (!delivery.orderId) return <p>Independent delivery</p>
  const order = view.book.procurement.find(row => row.operationId === delivery.orderId)
  if (order?.action !== 'order') return <p>Linked purchase order</p>
  const ordered = order.lines.find(line => line.code === delivery.code)
  const item = view.items.get(delivery.code)
  const pending = remainingOrderLines(order, view.book.bills).find(row => row.code === delivery.code)
  if (!item || !ordered) return <p>PO-{order.number}</p>
  const amount = (value: number) => view.quantity(item.code, fromLegacy(value, item.kind))
  return <p>PO-{order.number} · Ordered {amount(ordered.quantity)} · Still to receive {amount(pending?.quantity ?? 0)}</p>
}

function Delivery({ delivery, view, entry }: DeliveryProps) {
  const { code, accepted, damaged, supplier, reference, date, lot, expiry } = delivery
  const spec = entry ? view.records.get(entry.specId ?? '') : applicableSpec(view.entries, view.siteId, code, date)
  return <>
    <p>{supplier} · {reference} · {businessDate(date)}</p>
    <p>Lot {lot} · {expiry ? 'Expires ' + businessDate(expiry) : 'Expiry unspecified'}</p>
    <Order view={view} delivery={delivery}/>
    <Figures values={{ Accepted: view.quantity(code, accepted), Rejected: view.quantity(code, damaged) }}/>
    {!!entry?.priorDeficit && <p>Applied to prior shortage · {view.quantity(code, entry.priorDeficit)}</p>}
    {spec?.change.action === 'spec' && <Defaults view={view} spec={spec.change}/>}
    {!entry && <p>Only accepted stock enters this site. Match the invoice separately.</p>}
  </>
}

function Trial({ view, issue, end }: { view: View; issue: TrialIssue; end?: TrialClose }) {
  const lot = view.delivery(issue.receiptId)
  if (!lot) return <p>Delivery unavailable.</p>
  const amount = (n: number) => view.quantity(lot.code, n)
  return <>
    <strong>{lot.code} · {view.items.get(lot.code)?.name}</strong>
    <p>{issue.trial} · {lot.supplier} · {lot.reference} · Lot {lot.lot}</p>
    {!end ? <p>Issue {amount(issue.quantity)} to the trial. This creates no finished stock.</p> : <>
      <p>{end.cancelled ? 'Cancelled' : 'Completed'} · {end.safe ? 'Safe return verified' : 'No return'}</p>
      <Figures values={{ Issued: amount(issue.quantity), Returned: amount(end.returned),
        'Total usage': amount(issue.quantity - end.returned), 'Of which discarded': amount(end.discarded) }}/>
    </>}
  </>
}

type Props = { view: View; change: SupplyChange; entry?: SupplyEntry; differences?: string[] }

export function Facts({ view, change, entry, differences }: Props) {
  const issue = change.action === 'reconcile' ? view.records.get(change.issueId)?.change : undefined
  return <div className="workspace-stack supply-facts">
    {'code' in change && <strong>{change.code} · {view.items.get(change.code)?.name}</strong>}
    {change.action === 'spec' && <Defaults view={view} spec={change}/>}
    {change.action === 'delivery' && <Delivery delivery={change} view={view} entry={entry}/>}
    {change.action === 'invoice' && <Invoice view={view} invoice={change} differences={differences ?? change.reviewed ?? entry?.differences} approved={!!entry}/>}
    {change.action === 'issue' && <Trial view={view} issue={change}/>}
    {change.action === 'reconcile' && issue?.action === 'issue' && <Trial view={view} issue={issue} end={change}/>}
    {'reason' in change && change.reason && <p>Reason · {change.reason}</p>}
  </div>
}
