import { taxSum } from '../../../modules/tax/index'
import { taxDecimal, type AssessedLine, type TaxComponents, type TaxLine, type Totals, type Flow } from '../../../shared/tax'
import { activityNames, states } from '../../../shared/siteOptions'
import { businessDate, time } from '../../format'
import { supplies, treatments } from '../options'
import { components, parts } from './draft'

export function rupees(value: number) {
  const [whole, fraction] = taxDecimal(Math.abs(value)).split('.')
  return (value < 0 ? '−' : '') + '₹' + BigInt(whole).toLocaleString('en-IN') + '.' + fraction
}

function Figures({ values }: { values: Record<string, number> }) {
  return <dl className="gst-figures">
    {Object.entries(values).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{rupees(value)}</dd></div>)}
  </dl>
}

function Components({ amounts }: { amounts: TaxComponents }) {
  return <Figures values={Object.fromEntries(parts.map(key => [components[key], amounts[key]]))}/>
}

const totalLabel = { sale: 'Due from customer', purchase: 'Supplier payable', transfer: 'Assessed transfer value' }

export function Total({ totals, round, flow }: { totals: Totals; round: boolean; flow: Flow }) {
  return <div className="gst-total workspace-stack">
    <div className="gst-line-title"><h3>{totalLabel[flow]}</h3><strong>{rupees(totals.payable)}</strong></div>
    <Figures values={{ 'Base value': totals.base, 'Total tax': taxSum(totals.tax), 'Reverse charge': totals.recipient,
      'Before rounding': totals.supplier, [round ? 'Rounding adjustment' : 'No rounding']: totals.rounding }}/>
    <Components amounts={totals.tax}/>
    {flow === 'transfer' && <p>This assessment creates no payment obligation between sites.</p>}
    {totals.recipient > 0 && <p>Reverse charge is payable by the recipient separately from the supplier amount.</p>}
  </div>
}

function Trace({ assessment }: { assessment: AssessedLine }) {
  const { rule, actor, at, revision } = assessment.rule
  return <details className="gst-trace">
    <summary className="workspace-disclosure">Rule #{revision} · Evidence</summary>
    <p>Recorded by {actor} · {businessDate(at)} · {time(at)} IST · Reviewed by {rule.reviewer}</p>
    <p>Original period {rule.from} to {rule.through} · {rule.jurisdiction}</p>
    <p>{rule.authority} · {rule.source}</p>
    <p>Conditions · {rule.conditions}</p>
    <p>Worked example · {rule.example}</p>
  </details>
}

function Reference({ assessment }: { assessment: AssessedLine }) {
  const { rule } = assessment.rule
  const code = rule.supply === 'goods' ? 'HSN' : 'SAC'
  const charge = rule.reverse ? 'Reverse charge' : 'Forward charge'
  return <>
    <p>{supplies[rule.supply]} · {code} {rule.code} · {treatments[rule.treatment]}
      {rule.treatment === 'taxable' && ' · ' + charge}</p>
    <p>GST {taxDecimal(rule.gstBps)}% · Cess {taxDecimal(rule.cessBps)}% · {rule.source}</p>
    <Trace assessment={assessment}/>
  </>
}

function Calculation({ line, assessment }: { line: TaxLine; assessment: AssessedLine }) {
  const { rule } = assessment.rule
  if (rule.treatment !== 'taxable') return <p>{treatments[rule.treatment]} · No tax added under this rule.</p>
  const net = rupees(line.amount - line.discount)
  const tax = rupees(taxSum(assessment.tax))
  if (rule.reverse) return <p>The recipient accounts for {tax} separately. The supplier amount stays at {net}.</p>
  if (line.inclusive) return <p>The net price of {net} includes {tax} in tax, leaving {rupees(assessment.base)} before tax.</p>
  return <p>After discount, {net} plus {tax} in tax gives {rupees(assessment.supplier)}.</p>
}

const levy = { igst: 'Interstate · IGST', sgst: 'Local · CGST + SGST', utgst: 'Local · CGST + UTGST' }
const basis = { handover: 'Handover', delivery: 'Delivery', performance: 'Service' }

export function Detail({ line, assessment, n }: { line: TaxLine; assessment: AssessedLine; n: number }) {
  return <article className="workspace-card workspace-stack" aria-label={'Tax line ' + n}>
    <div className="gst-line-title">
      <h3>{n} · {line.item}</h3><b>{rupees(taxSum(assessment.tax))} tax</b>
    </div>
    <div>
      <p>Activity · {activityNames[assessment.rule.rule.activity]}</p>
      <p>{basis[line.place]} in {states[line.placeState]} · Place of supply in {states[assessment.placeState]}</p>
      <p>{assessment.reason} {levy[assessment.levy]}</p>
    </div>
    <Figures values={{ [line.inclusive ? 'Tax included' : 'Before tax']: line.amount, Discount: line.discount,
      'Base value': assessment.base, 'Supplier amount': assessment.supplier, 'Reverse charge': assessment.recipient }}/>
    <Components amounts={assessment.tax}/>
    <Calculation line={line} assessment={assessment}/>
    {line.actual && <div className="gst-invoice">
      <h3>Matched supplier components</h3>
      <Components amounts={line.actual}/>
    </div>}
    <div><Reference assessment={assessment}/></div>
  </article>
}
