import { useId } from 'react'
import { latestSuppliers } from '../../../shared/procurement'
import type { Choice, Context, Item } from './choices'

type Basic = { label: string; name: string }
type Input = Basic & {
  initial?: string; placeholder?: string; optional?: boolean; decimal?: boolean; date?: boolean; readOnly?: boolean
}

export function Field({ name, label, date, decimal, initial, optional, placeholder, readOnly }: Input) {
  return <label className="workspace-label">{label}
    <input className="workspace-control" aria-label={label} name={name} defaultValue={initial}
      type={date ? 'date' : 'text'} required={!optional} placeholder={optional && !placeholder ? 'Optional' : placeholder}
      readOnly={readOnly} inputMode={decimal ? 'decimal' : undefined}/>
  </label>
}

export function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now())
}

type Picker = Basic & {
  choices: Choice[]; selected: string; select: (value: string) => void; empty?: string
}

export function Select({ name, label, choices, selected, select, empty }: Picker) {
  return <label className="workspace-label">{label}
    <select className="workspace-control" aria-label={label} name={name} required={!empty}
      value={selected} onChange={event => select(event.currentTarget.value)}>
      <option value="">{empty ?? 'Choose…'}</option>
      {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </select>
  </label>
}

export function itemChoices(items: Item[]) {
  return items.map(({ code, name }) => ({ value: code, label: code + ' · ' + name }))
}

export function Units({ item }: { item?: Item }) {
  if (item?.kind === 'packaging') return <p>Enter whole packaging units.</p>
  if (item) return <p>Enter grams, or include a unit such as 500 mg or 10 kg.</p>
  return <p>Use grams, mg or kg for ingredients and whole units for packaging.</p>
}

type SupplierProps = Pick<Context, 'book'> & { initial?: string; fixed?: boolean }

export function Supplier({ book, initial, fixed }: SupplierProps) {
  const list = useId()
  const suppliers = latestSuppliers(book.procurement).filter(row => row.active)
  return <label className="workspace-label">Supplier
    <input name="supplier" aria-label="Supplier" required defaultValue={initial} list={list} className="workspace-control"
      autoComplete="off" readOnly={fixed} placeholder="Select or enter a supplier"/>
    <datalist id={list}>{suppliers.map(row => <option key={row.operationId} value={row.supplier}/>)}</datalist>
  </label>
}
