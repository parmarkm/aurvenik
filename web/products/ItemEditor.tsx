import { useId } from 'react'
import { Check } from 'lucide-react'
import { nextBarcode, type MenuData, type StockMode } from '../../shared/products'
import { Modal } from '../Modal'
import { money } from '../format'
import { useEditor, type EditorProps } from './editor'
import { ruleHelp, ruleLocked, ruleNames } from './stockRules'

type Fields = Pick<ReturnType<typeof useEditor>, 'form' | 'change'> & { data: MenuData }

function BarcodeField({ form, change, data }: Fields) {
  const hint = useId()
  const suggested = !form.id && form.barcode === nextBarcode(data.products, data.revision)
  return <div className="item-stock-field">
    <div className="workspace-fields">
      <label>Barcode
        <input inputMode="numeric" required={form.active} value={form.barcode} placeholder="6–18 digits"
          aria-describedby={hint} onFocus={event => event.currentTarget.select()}
          onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }}
          onChange={event => change({ barcode: event.target.value })}/>
      </label>
      {!form.barcode && <button type="button" className="secondary"
        onClick={() => change({ barcode: nextBarcode(data.products, data.revision) })}>Generate</button>}
    </div>
    <p id={hint}>{suggested ? 'Suggested internal code. Scan or type a retail barcode to replace it.'
      : 'A unique code of 6–18 digits is required for sale.'}</p>
  </div>
}

function StockRule({ form, change, data }: Fields) {
  const hint = useId()
  const locked = ruleLocked(data, form.id)
  return <div className="item-stock-field">
    <label>Stock rule
      <select className="workspace-control" value={form.stockMode} aria-describedby={hint} disabled={locked}
        onChange={event => change({ stockMode: event.target.value as StockMode })}>
        {Object.entries(ruleNames).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
      </select>
    </label>
    <p id={hint}>{locked ? 'The first batch or purchase locks this rule.' : ruleHelp[form.stockMode]}</p>
  </div>
}

function ItemDetails({ form, change, data }: Fields) {
  const suggestions = useId()
  const categories = [...new Set(data.products.map(p => p.category))]
  return <>
    <label>Item name
      <input required autoFocus value={form.name} maxLength={64} placeholder="Mango Tart"
        onChange={e => change({ name: e.target.value })}/>
    </label>
    <div className="item-price-row">
      <label>Category
        <input required value={form.category} maxLength={32} placeholder="Choose or type"
          list={suggestions} onChange={e => change({ category: e.target.value })}/>
      </label>
      <label>Price (₹)
        <input required inputMode="decimal" value={form.price} placeholder="95.00"
          onChange={e => change({ price: e.target.value })}/>
      </label>
    </div>
    <datalist id={suggestions}>{categories.map(c => <option key={c} value={c}/>)}</datalist>
  </>
}

function Fields(props: Fields) {
  const { form, change } = props
  return <>
    <ItemDetails {...props}/>
    <StockRule {...props}/>
    <BarcodeField {...props}/>
    <label className="item-available">
      <input type="checkbox" checked={form.active} onChange={e => change({ active: e.target.checked })}/>
      Available for sale
    </label>
    {!form.active && <p>Archived items stay on past receipts and leave the selling menu.</p>}
  </>
}

export function ItemEditor(props: EditorProps) {
  const { initial, menu, close } = props
  const { form, change, error, submit, busy, retry } = useEditor(props)
  const previous = menu.data.products.find(p => p.id === initial?.id)
  const label = busy ? 'Saving…' : retry ? 'Retry save' : 'Save item'
  return <Modal title={previous ? 'Edit item' : 'Add item'} close={busy ? undefined : close}>
    {previous && <p className="item-before">Current · {previous.name} · {previous.category} · {money(previous.price)}
      {' · ' + ruleNames[previous.stockMode ?? 'batch']}{previous.barcode && ' · ' + previous.barcode}{!previous.active && ' · Archived'}</p>}
    <form className="item-editor" onSubmit={event => { event.preventDefault(); submit() }}>
      <fieldset disabled={busy || !!retry}>
        <Fields form={form} change={change} data={menu.data}/>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={close} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy}><Check size={18}/>{label}</button>
      </div>
    </form>
  </Modal>
}
