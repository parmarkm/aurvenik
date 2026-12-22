import { useState } from 'react'
import type { PosDraft, PosPreview, PosView } from '../../shared/posBilling'
import { Invoice } from '../branding/Invoice'
import { ThermalReceipt } from '../branding/ThermalReceipt'
import { Select } from './fields'
import { ItemRules } from './PosRules'

function Formats({ samples }: Pick<PosPreview, 'samples'>) {
  const [index, choose] = useState(0)
  const [ticket, select] = useState(true)
  const sale = samples[index]
  const options = Object.fromEntries(samples.map((item, i) => [String(i), item.lines[0].name]))
  return <section className="workspace-stack pos-preview">
    <div className="books-row">
      <nav className="books-tabs" aria-label="Receipt format">
        <button type="button" aria-pressed={ticket} onClick={() => select(true)}>Thermal</button>
        <button type="button" aria-pressed={!ticket} onClick={() => select(false)}>A4</button>
      </nav>
      {samples.length > 1 && <Select label="Sample item" value={index} options={options} onChange={e => choose(Number(e.target.value))}/>}
    </div>
    {ticket ? <ThermalReceipt sale={sale} sample/> : <Invoice sale={sale} sample/>}
    <p>Sample only. This review creates no sale or invoice number.</p>
  </section>
}

type Props = { view: PosView; input: PosDraft; preview: PosPreview }

export function PosReview({ view, input: { config }, preview }: Props) {
  if (!config) return <p>Pause automatic issue for future orders. Paid POS receipts will need same-day billing in Books.
    Already issued documents stay unchanged.</p>
  const total = view.menu.products.filter(p => p.active).length
  const excluded = view.menu.products.filter(p => p.active && !config.items.some(i => i.productId === p.id))
  return <>
    <div className="books-row">
      <h3>Approve both receipt formats</h3>
      <span className="books-tag">{config.items.length} of {total} items</span>
    </div>
    <p>After approval, cash confirmation issues the bill and posts the sale. Split taxable and exempt items into separate orders.</p>
    {!!excluded.length && <p className="workspace-error">Blocked at checkout · {excluded.map(p => p.name).join(', ')}</p>}
    <div className="pos-review">
      <ItemRules view={view} config={config}/>
      <Formats samples={preview.samples}/>
    </div>
  </>
}
