import type { BillDocument } from '../../shared/billing'
import { activityNames } from '../../shared/siteOptions'
import { taxDecimal } from '../../shared/tax'
import { inr } from '../rupee'
import { location } from './Header'

type LineProps = { bill: BillDocument; index: number }
type Assessed = BillDocument['result']['lines'][number]
const places = { performance: 'Performed in', delivery: 'Delivered in', handover: 'Handed over in' }
const treatments = { taxable: 'Taxable', exempt: 'Exempt', nil: 'Nil-rated', 'non-gst': 'Non-GST' }

function Description({ bill, index }: LineProps) {
  const item = bill.facts.lines[index]
  const assessed = bill.result.lines[index]
  const { rule, revision } = assessed.rule
  const code = rule.supply === 'goods' ? 'HSN ' : 'SAC '
  return <div>
    <strong>{item.item}</strong>
    <span>{activityNames[rule.activity]} · {code}{rule.code} · Rule #{revision}</span>
    <span>{places[item.place]} {location(item.placeState)}</span>
    <span>Place of supply · {location(assessed.placeState)}</span>
  </div>
}

function Pricing({ bill, index }: LineProps) {
  if (bill.original) return <div>Value adjustment</div>
  const item = bill.facts.lines[index]
  const { quantity } = bill.order.lines[index]
  return <div>
    <b>{quantity} × {inr(item.amount / quantity)}</b>
    <span>{item.inclusive ? 'Tax included' : 'Before tax'}</span>
    {item.discount > 0 && <span>Discount {inr(item.discount)}</span>}
  </div>
}

function Rate({ line }: { line: Assessed }) {
  const { treatment, gstBps, cessBps } = line.rule.rule
  return <span>
    {treatment === 'taxable' ? 'GST ' + taxDecimal(gstBps) + '%' : treatments[treatment]}
    {cessBps > 0 && ' · Cess ' + taxDecimal(cessBps) + '%'}
  </span>
}

function Taxes({ line }: { line: Assessed }) {
  return <div>
    <span>Base {inr(line.base)}</span>
    <Rate line={line}/>
    {Object.entries(line.tax).map(([name, value]) => value > 0 &&
      <span key={name}>{name.toUpperCase()} {inr(value)}</span>)}
  </div>
}

export function Lines({ bill }: { bill: BillDocument }) {
  return <ol aria-label="Document lines">
    {bill.result.lines.map((line, index) => <li key={index}>
      <Description bill={bill} index={index}/>
      <Pricing bill={bill} index={index}/>
      <Taxes line={line}/>
      <strong>{inr(line.supplier)}</strong>
    </li>)}
  </ol>
}
