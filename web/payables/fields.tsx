import type { ReactNode } from 'react'
import { taxDecimal } from '../../shared/tax'

type Field = {
  label: string; name: string; initial?: string; optional?: boolean; list?: string; max?: number
  placeholder?: string; type?: 'text' | 'date'; decimal?: boolean
}

export function Input({ label, name, initial, optional, max, type, list, placeholder, decimal }: Field) {
  return <label className="workspace-label">{label}
    <input className="workspace-control" type={type ?? 'text'} inputMode={decimal ? 'decimal' : undefined}
      autoComplete="off" name={name} defaultValue={initial} required={!optional} maxLength={max ?? 240}
      list={list} placeholder={placeholder}/>
  </label>
}

type ChoiceProps = Pick<Field, 'label' | 'name' | 'initial' | 'optional'> & {
  children: ReactNode; select?: (value: string) => void; prompt?: string
}

export function Choice({ label, name, initial, optional, children, select, prompt }: ChoiceProps) {
  return <label className="workspace-label">{label}
    <select className="workspace-control" aria-label={label} name={name} defaultValue={initial ?? ''} required={!optional}
      onChange={event => select?.(event.currentTarget.value)}>
      <option value="">{prompt ?? 'Choose…'}</option>
      {children}
    </select>
  </label>
}

export function Amount({ paise, label = 'Amount (₹)' }: { paise?: number; label?: string }) {
  return <Input name="amount" label={label} decimal initial={paise === undefined ? '' : taxDecimal(paise)}
    placeholder="0.00" max={18}/>
}

export function Destination() {
  return <Choice label="Cost destination" name="destination">
    <option value="inventory">Inventory · on hand</option>
    <option value="production">Production · in progress</option>
    <option value="expense">Expense · used</option>
  </Choice>
}

export function Evidence() {
  return <Input label="Evidence reference" name="evidence" placeholder="Document or reconciliation reference"/>
}

export function Facts({ items }: { items: Record<string, ReactNode> }) {
  return <dl className="ap-facts">
    {Object.entries(items).map(([key, value]) => value != null && <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
  </dl>
}
