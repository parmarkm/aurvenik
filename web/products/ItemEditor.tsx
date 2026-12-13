import { useId } from 'react'
import { Check } from 'lucide-react'
import { Modal } from '../Modal'
import { money } from '../format'
import { useEditor, type EditorProps } from './editor'

type Fields = Pick<ReturnType<typeof useEditor>, 'form' | 'change'> & { categories: string[] }

function BarcodeField({ form, change }: Omit<Fields, 'categories'>) {
  return <label>Barcode
    <input inputMode="numeric" value={form.barcode} placeholder="Optional · 6–18 digits"
      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }}
      onChange={event => change({ barcode: event.target.value })}/>
  </label>
}

function Fields({ form, change, categories }: Fields) {
  const suggestions = useId()
  return <>
    <label>Item name
      <input required autoFocus value={form.name} maxLength={64} placeholder="Mango Tart"
        onChange={e => change({ name: e.target.value })}/>
    </label>
    <label>Category
      <input required value={form.category} maxLength={32} placeholder="Choose or type a new category"
        list={suggestions} onChange={e => change({ category: e.target.value })}/>
    </label>
    <datalist id={suggestions}>{categories.map(c => <option key={c} value={c}/>)}</datalist>
    <label>Price (₹)
      <input required inputMode="decimal" value={form.price} placeholder="95.00"
        onChange={e => change({ price: e.target.value })}/>
    </label>
    <BarcodeField form={form} change={change}/>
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
  const categories = [...new Set(menu.data.products.map(p => p.category))]
  const label = busy ? 'Saving…' : retry ? 'Retry save' : 'Save item'
  return <Modal title={previous ? 'Edit item' : 'Add item'} close={busy ? undefined : close}>
    {previous && <p className="item-before">Current · {previous.name} · {previous.category} · {money(previous.price)}
      {previous.barcode && ' · ' + previous.barcode}{!previous.active && ' · Archived'}</p>}
    <form className="item-editor" onSubmit={event => { event.preventDefault(); submit() }}>
      <fieldset disabled={busy || !!retry}>
        <Fields form={form} change={change} categories={categories}/>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={close} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy}><Check size={18}/>{label}</button>
      </div>
    </form>
  </Modal>
}
