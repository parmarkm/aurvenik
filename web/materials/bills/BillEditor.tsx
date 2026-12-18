import { memo, useId, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { BillInput } from '../../../shared/materialBills'
import { OrderPicker, SupplierChoices } from './InvoiceCheck'
import type { ProcurementContext } from './orderMatch'
import { newId } from '../../operation'
import { DraftAmount } from './DraftAmount'
import { blankLine, lineUnit, parseLine, rate, review, selected, type Draft, type Line } from './billDraft'

type Props = {
  context: ProcurementContext; items: MaterialItem[]; draft: Draft; edit: (draft: Draft) => void; check: (input: BillInput) => void; cancel: () => void
}

type Fields = { number: number; line: Line; update: (part: Partial<Line>) => void; item?: MaterialItem }

function Reference({ draft, edit, context }: Pick<Props, 'draft' | 'edit' | 'context'>) {
  return <div className="bill-reference">
    <SupplierChoices context={context}/>
    <label className="workspace-label">Supplier
      <input className="workspace-control" required readOnly={!!draft.orderId} list="invoice-suppliers" maxLength={120} autoComplete="off"
        value={draft.supplier} onChange={e => edit({ ...draft, supplier: e.target.value })}/>
    </label>
    <label className="workspace-label">Invoice number
      <input className="workspace-control" required maxLength={64}
        value={draft.invoiceNumber} onChange={e => edit({ ...draft, invoiceNumber: e.target.value })}/>
    </label>
    <label className="workspace-label">Invoice date
      <input className="workspace-control" required type="date"
        value={draft.invoiceDate} onChange={e => edit({ ...draft, invoiceDate: e.target.value })}/>
    </label>
  </div>
}

function Amounts({ line, update, number: n }: Fields) {
  return <>
    <label className="workspace-label">Amount before tax (₹)
      <input className="workspace-control" aria-label={'Amount before tax ' + n + ' (₹)'} required inputMode="decimal"
        value={line.amount} placeholder="Line amount" onChange={e => update({ amount: e.target.value })}/>
    </label>
    <label className="workspace-label">Tax (₹)
      <input className="workspace-control" aria-label={'Tax ' + n + ' (₹)'} inputMode="decimal"
        value={line.tax} placeholder="0.00" onChange={e => update({ tax: e.target.value })}/>
    </label>
  </>
}

function Quantity({ line, update, number: n, item }: Fields) {
  const unit = lineUnit(line, item)
  return <>
    <label className="workspace-label">Quantity
      <input className="workspace-control" aria-label={'Quantity ' + n} required
        inputMode={unit === 'kg' ? 'decimal' : 'numeric'} value={line.quantity} onChange={e => update({ quantity: e.target.value })}/>
    </label>
    <label className="workspace-label">Unit
      <select className="workspace-control" aria-label={'Unit ' + n} value={unit}
        onChange={e => update({ unit: e.target.value, packSize: '' })}>
        {item?.kind === 'packaging' ? <option value="units">Units</option> :
          <><option value="g">g</option><option value="kg">kg</option></>}
        <option value="packs">Packs</option>
      </select>
    </label>
  </>
}

function Trace({ number: n, line, update, item }: Fields) {
  return <div className="bill-trace">
    {line.unit === 'packs' && <label className="workspace-label">
      {item?.kind === 'packaging' ? 'Units per pack' : 'Grams per pack'}
      <input className="workspace-control" aria-label={'Pack size ' + n} required inputMode="numeric"
        value={line.packSize} onChange={e => update({ packSize: e.target.value })}/>
    </label>}
    <label className="workspace-label">Lot
      <input className="workspace-control" aria-label={'Lot ' + n} maxLength={64} placeholder="Optional"
        value={line.lot} onChange={e => update({ lot: e.target.value })}/>
    </label>
    <label className="workspace-label">Expiry
      <input className="workspace-control" type="date" aria-label={'Expiry ' + n}
        value={line.expiry} onChange={e => update({ expiry: e.target.value })}/>
    </label>
  </div>
}

function MaterialField({ list, line, number, item, update }: Fields & { list: string }) {
  const parsed = parseLine(line, item)
  return <div>
    <label className="workspace-label">Material {number}
      <input className="workspace-control" list={list} required autoComplete="off" placeholder="Name, code or GTIN"
        value={line.material} onChange={e => update({ material: e.target.value, unit: 'g', packSize: '' })}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && item) e.preventDefault() }}/>
    </label>
    {item && <p className="bill-match">
      {item.name} · {item.code}{item.hsn && ' · HSN ' + item.hsn}
      {parsed && ' · ' + parsed.quantity + (item.kind === 'ingredient' ? ' g' : ' units') + ' · ' + rate(parsed, item.kind)}
    </p>}
  </div>
}

const Choices = memo(function Choices({ items, list }: { items: MaterialItem[]; list: string }) {
  return <datalist id={list}>{items.map(item => <option key={item.code} value={item.code}
    label={[item.name, item.category, item.gtin].filter(Boolean).join(' · ')}/>)}</datalist>
})

function BillLines({ draft, edit, items }: Pick<Props, 'draft' | 'edit' | 'items'>) {
  const list = useId()
  const { lines } = draft
  return <>
    <Choices items={items} list={list}/>
    {lines.map((line, index) => {
      const update = (part: Partial<Line>) => edit({ ...draft, lines: lines.with(index, { ...line, ...part }) })
      const fields = { number: index + 1, item: selected(items, line.material), line, update }
      return <fieldset key={index} className="bill-line">
        <div className="bill-item">
          <MaterialField {...fields} list={list}/>
          {lines.length > 1 && <button type="button" className="secondary" aria-label={'Remove line ' + fields.number}
            onClick={() => edit({ ...draft, lines: lines.filter((_, i) => index !== i) })}><Trash2 size={16}/></button>}
        </div>
        <div className="bill-numbers"><Quantity {...fields}/><Amounts {...fields}/></div>
        <Trace {...fields}/>
      </fieldset>
    })}
  </>
}

export function BillEditor({ draft, items, edit, check, cancel, context }: Props) {
  const [error, warn] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const result = review(draft, items, newId())
    if (typeof result === 'string') return warn(result)
    check(result)
  }
  return <form className="bill-editor workspace-stack" onSubmit={submit}>
    <OrderPicker draft={draft} edit={edit} context={context}/>
    <Reference context={context} draft={draft} edit={edit}/>
    <p>Enter each line amount before tax. For liquids use the actual net weight in grams.</p>
    <BillLines draft={draft} edit={edit} items={items}/>
    <button type="button" className="secondary" disabled={draft.lines.length === 100}
      onClick={() => edit({ ...draft, lines: [...draft.lines, blankLine()] })}>
      <Plus size={17}/>Add line
    </button>
    <DraftAmount lines={draft.lines}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      <button type="button" className="secondary" onClick={cancel}>Cancel</button>
      <button className="primary">Review bill</button>
    </div>
  </form>
}
