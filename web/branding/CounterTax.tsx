import type { Sale } from '../../shared/contracts'
import { states } from '../../shared/siteOptions'
import { taxDecimal } from '../../shared/tax'
import { businessDate } from '../format'
import { inr } from '../rupee'
import './counter-tax.css'

type Fiscal = NonNullable<Sale['fiscal']>
type Facts = { fiscal: Fiscal }

export function CounterTitle({ fiscal, sample }: Facts & { sample?: boolean }) {
  return <div className="counter-title">
    <small>{sample ? 'Practice preview' : 'Practice only'}</small>
    <strong>{fiscal.kind === 'invoice' ? 'Tax invoice' : 'Bill of supply'}</strong>
    {!sample && <span>{fiscal.number} · {businessDate(fiscal.date)}</span>}
  </div>
}

export function CounterIssuer({ fiscal, merchant }: Facts & { merchant?: string }) {
  return <div className="counter-issuer">
    {merchant !== fiscal.legalName && <b>{fiscal.legalName}</b>}
    <span>{fiscal.location}</span>
    <span>{fiscal.supplierAddress}</span>
    <span>GSTIN {fiscal.gstin}</span>
    {fiscal.fssai && <span>FSSAI {fiscal.fssai}</span>}
    <span>Place of supply · {states[fiscal.stateCode]} ({fiscal.stateCode})</span>
  </div>
}

function rate(line: Fiscal['lines'][number]) {
  if (line.treatment !== 'taxable') return line.treatment === 'nil' ? 'Nil-rated' : 'Exempt'
  const cess = line.cessBps ? ' · Cess ' + taxDecimal(line.cessBps) + '%' : ''
  return 'GST ' + taxDecimal(line.gstBps) + '%' + cess + ' included'
}

// Prices already include the tax. Never reconstruct a historical amount from a rate.
export function CounterLine({ fiscal, productId }: Facts & { productId: string }) {
  const line = fiscal.lines.find(item => item.productId === productId)
  if (!line) return null
  return <small className="counter-line">
    {line.supply === 'goods' ? 'HSN' : 'SAC'} {line.code} · {rate(line)}
    <br/>Base {inr(line.base)}
  </small>
}

const components = ['cgst', 'sgst', 'utgst', 'igst', 'cess'] as const

export function CounterTax({ fiscal }: Facts) {
  return <dl className="counter-tax">
    <div><dt>Value before tax</dt> <dd>{inr(fiscal.base)}</dd></div>
    {components.map(name => fiscal.tax[name] > 0 &&
      <div key={name}><dt>{name.toUpperCase()}</dt> <dd>{inr(fiscal.tax[name])}</dd></div>)}
  </dl>
}
