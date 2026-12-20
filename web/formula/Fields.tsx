import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { parseQuantity } from '../../shared/supply'

type Field<T> = { label: string; value: T; set: (value: T) => void; disabled?: boolean }

export function Text({ label, value, set, disabled, multiline }: Field<string> & { multiline?: boolean }) {
  return <label className="workspace-label">{label}
    {multiline
      ? <textarea className="workspace-control" rows={3} disabled={disabled} value={value} onChange={e => set(e.target.value)}/>
      : <input className="workspace-control" disabled={disabled} value={value} onChange={e => set(e.target.value)}/>}
  </label>
}

export function Choice({ label, value, set, children }: Field<string> & { children: ReactNode }) {
  return <label className="workspace-label">{label}
    <select className="workspace-control" value={value} onChange={e => set(e.target.value)}>{children}</select>
  </label>
}

export function Numeric({ label, value, set }: Field<number>) {
  return <label className="workspace-label">{label}
    <input type="number" min={0} step="any" className="workspace-control" value={Number.isFinite(value) ? value : ''}
      onChange={e => set(e.target.valueAsNumber)}/>
  </label>
}

export function Percent({ label, value, set }: Field<number>) {
  const [typing, type] = useState<string>()
  const valid = Number.isInteger(value)
  return <label className="workspace-label">{label} (%)
    <input className="workspace-control" inputMode="decimal" value={typing ?? (valid ? value / 100 : '')}
      aria-invalid={!valid} onBlur={() => valid && type(undefined)}
      onChange={e => {
        const raw = e.target.value
        type(raw)
        const [whole, fraction = ''] = raw.split('.')
        set(/^\d+(?:\.\d{1,2})?$/.test(raw) ? Number(whole + fraction.padEnd(2, '0')) : NaN)
      }}/>
    {!valid && <span>Use up to two decimal places.</span>}
  </label>
}

export function Mass({ label, value, set }: Field<number>) {
  const [typing, type] = useState<string>()
  const valid = Number.isSafeInteger(value)
  const normal = valid ? String(value / 1000) : ''
  return <label className="workspace-label">{label} (g)
    <input className="workspace-control" placeholder="g, kg or mg" value={typing ?? normal}
      aria-invalid={!valid} onBlur={() => valid && type(undefined)}
      onChange={e => {
        type(e.target.value)
        set(parseQuantity(e.target.value, 'ingredient') ?? NaN)
      }}/>
    {!valid && <span>Use g, kg or mg to the nearest mg.</span>}
  </label>
}

export function Order<T>({ rows, set, index, label }: {
  rows: T[]; set: (items: T[]) => void; index: number; label: string
}) {
  function move(delta: number) {
    const copy = rows.slice()
    copy.splice(index + delta, 0, ...copy.splice(index, 1))
    set(copy)
  }
  return <div className="formula-order">
    <button className="secondary" aria-label={'Move ' + label + ' up'} disabled={!index}
      onClick={() => move(-1)}><ArrowUp size={16}/></button>
    <button className="secondary" aria-label={'Move ' + label + ' down'} disabled={index === rows.length - 1}
      onClick={() => move(1)}><ArrowDown size={16}/></button>
    <button className="secondary" aria-label={'Remove ' + label}
      onClick={() => set(rows.filter((_, i) => i !== index))}><Trash2 size={16}/></button>
  </div>
}
