import { memo, useId } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { money } from '../../format'
import { blankLine, parseLine, rate, scaled, selected, type Line } from '../bills/billDraft'
import { materialQuantity, sameMaterial } from '../stockAction'
import type { Draft } from './draft'
import type { Data } from './model'

type Props = { data: Data; draft: Draft; edit: (draft: Draft) => void }
type Fields = {
  line: Line; item?: MaterialItem; n: number; locked: boolean
  update: (part: Partial<Line>) => void
}

const Options = memo(function Options({ items, list }: { items: MaterialItem[]; list: string }) {
  return <datalist id={list}>
    {items.map(item => <option key={item.code} value={item.code} label={[item.name, item.gtin].filter(Boolean).join(' · ')}/>)}
  </datalist>
})

function Material({ item, line, n, locked, update, list }: Fields & { list: string }) {
  const parsed = parseLine(line, item)
  return <div className="buy-item">
    <label className="workspace-label">Material {n}
      <input className="workspace-control" required autoComplete="off" list={list} value={line.material}
        disabled={locked} placeholder="Name, code or GTIN"
        onKeyDown={e => { if (e.key === 'Enter' && item && !e.nativeEvent.isComposing) e.preventDefault() }}
        onChange={e => update({ material: e.target.value })}/>
    </label>
    {item && <p>{item.name} · {item.code}{parsed && ' · ' + rate(parsed, item.kind)}</p>}
  </div>
}

function Quantities({ line, item, locked, n, update }: Fields) {
  const unit = item?.kind === 'packaging' ? 'units' : line.unit
  return <>
    <label className="workspace-label">Quantity
      <input className="workspace-control" aria-label={'Quantity ' + n} required disabled={locked}
        inputMode={unit === 'kg' ? 'decimal' : 'numeric'} value={line.quantity}
        onChange={e => update({ quantity: e.target.value })}/>
    </label>
    <label className="workspace-label">Unit
      <select className="workspace-control" aria-label={'Unit ' + n} disabled={locked} value={unit}
        onChange={e => update({ unit: e.target.value })}>
        {unit === 'units' ? <option value="units">Units</option> : <><option value="g">g</option><option value="kg">kg</option></>}
      </select>
    </label>
  </>
}

function Price({ line, locked, n, update }: Fields) {
  return <>
    <label className="workspace-label">Before tax (₹)
      <input className="workspace-control" required inputMode="decimal" aria-label={'Amount before tax ' + n + ' (₹)'}
        placeholder="Line amount" disabled={locked} value={line.amount} onChange={e => update({ amount: e.target.value })}/>
    </label>
    <label className="workspace-label">Tax (₹)
      <input className="workspace-control" aria-label={'Tax ' + n + ' (₹)'} inputMode="decimal" placeholder="0.00"
        disabled={locked} value={line.tax} onChange={e => update({ tax: e.target.value })}/>
    </label>
  </>
}

function Total({ lines }: Pick<Draft, 'lines'>) {
  let total = 0
  for (const row of lines) {
    const amount = scaled(row.amount, 2)
    const tax = row.tax.trim() ? scaled(row.tax, 2) : 0
    total += amount + tax
    if (!Number.isSafeInteger(total) || amount <= 0) return null
  }
  return <p className="workspace-status material-line">Total with tax <strong>{money(total)}</strong></p>
}

function DocumentLine({ data, draft, edit, index, list }: Props & { index: number; list: string }) {
  const { lines, locked, action } = draft
  const line = lines[index]
  const update = (part: Partial<Line>) => edit({ ...draft, lines: lines.with(index, { ...line, ...part }) })
  const item = selected(data.book.items, line.material)
  const fields = { item, line, n: index + 1, locked, update }
  const balance = item && data.book.view.balances.find(row => sameMaterial(row, item))
  return <fieldset className="buy-line" data-priced={action !== 'indent'}>
    <Material {...fields} list={list}/>
    <Quantities {...fields}/>
    {action !== 'indent' && <Price {...fields} locked={locked && !!draft.quoteId}/>}
    {!locked && lines.length > 1 &&
      <button type="button" className="secondary" aria-label={'Remove line ' + fields.n}
        onClick={() => edit({ ...draft, lines: lines.filter((_, i) => i !== index) })}>
        <Trash2 size={16}/>
      </button>}
    {item && action === 'indent' && <p>Available {materialQuantity(balance?.available ?? 0, item.kind)}
      {item.reorderLevel !== undefined && ' · Reorder level ' + materialQuantity(item.reorderLevel, item.kind)}</p>}
  </fieldset>
}

export function DocumentLines(props: Props) {
  const list = useId()
  const { data, draft, edit } = props
  return <>
    <Options list={list} items={data.book.items}/>
    {draft.action !== 'indent' && <p>Enter line amounts before tax. Leave tax blank for zero tax.</p>}
    {draft.lines.map((_, index) => <DocumentLine key={index} {...props} index={index} list={list}/>)}
    {!draft.locked && <button type="button" className="secondary" disabled={draft.lines.length >= 100}
      onClick={() => edit({ ...draft, lines: [...draft.lines, blankLine()] })}><Plus size={17}/>Add line</button>}
    {draft.action !== 'indent' && <Total lines={draft.lines}/>}
  </>
}
