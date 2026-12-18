import { ArrowUpRight } from 'lucide-react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { SupplierOption } from '../../../shared/planning/suppliers'
import { businessDate, money } from '../../format'
import { materialQuantity } from '../stockAction'
import './supplierComparison.css'

type Props = {
  options: readonly SupplierOption[]
  quantity: number
  item: MaterialItem
  open: (supplier: string) => void
}
type Offer = Omit<Props, 'options'> & { row: SupplierOption; cheapest: number; bestCredit: boolean }

function creditStatus({ creditDays, availableCredit, eligibleCredit }: SupplierOption) {
  if (creditDays === undefined) return 'Credit terms unknown'
  if (!creditDays) return 'Pay on receipt'
  const term = creditDays + (creditDays === 1 ? ' day credit' : ' days credit')
  if (availableCredit === undefined) return term + ' · Confirm limit'
  return term + ' · ' + money(availableCredit) + (eligibleCredit ? ' available' : ' available, below cost')
}

function leadTime({ leadDays, late }: SupplierOption) {
  if (leadDays === undefined) return 'Confirm lead time'
  const lead = leadDays ? leadDays + (leadDays === 1 ? ' day' : ' days') + ' to deliver' : 'Same-day delivery'
  return late ? lead + ' · Likely late' : lead
}

function Estimate({ row, item, quantity, open, cheapest, bestCredit }: Offer) {
  return <div className="supplier-estimate">
    <div>
      <button className="stock-link" type="button" aria-label={'View supplier ' + row.supplier} onClick={() => open(row.supplier)}>
        {row.supplier}<ArrowUpRight size={15}/>
      </button>
      <small>{row.source === 'quote' ? 'Quote' : 'Invoice'} {row.reference} · {businessDate(row.asOf)}
        {row.basisQuantity !== quantity && ' · Based on ' + materialQuantity(row.basisQuantity, item.kind)}</small>
    </div>
    <div>
      <span data-late={row.late}>{leadTime(row)}</span>
      <small data-credit={bestCredit}>{bestCredit && 'Credit option · '}{creditStatus(row)}</small>
    </div>
    <div>
      <strong>{money(row.cost)}</strong>
      <small>{row.cost === cheapest ? 'Lowest estimate' : money(row.cost - cheapest) + ' more'}</small>
    </div>
  </div>
}

export function SupplierComparison({ options, ...props }: Props) {
  if (!options.length) return null
  const lowest = options.reduce((a, b) => b.cost < a.cost ? b : a)
  const credit = options.find(row => row.eligibleCredit)
  const picks = new Set([options[0], lowest, credit])
  const others = options.filter(row => !picks.has(row))
  const offer = (row: SupplierOption) => <Estimate key={row.supplier} {...props}
    row={row} cheapest={lowest.cost} bestCredit={row === credit}/>
  return <section className="supplier-comparison" aria-label="Supplier comparison">
    <h4>Supplier estimates for {materialQuantity(props.quantity, props.item.kind)}</h4>
    <p>Totals include tax. Check current prices, delivery and remaining credit before ordering.</p>
    {options.filter(row => picks.has(row)).map(offer)}
    {!!others.length && <details>
      <summary className="workspace-disclosure">Other suppliers ({others.length})</summary>
      {others.map(offer)}
    </details>}
  </section>
}
