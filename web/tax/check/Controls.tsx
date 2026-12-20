import { states } from '../../../shared/siteOptions'

export const stateOptions = Object.fromEntries(Object.entries(states).sort(([, a], [, b]) => a.localeCompare(b)))
type Control = { label: string; value: string; onChange: (value: string) => void }
export { Choice } from '../Choice'

type TextProps = Control & { required?: boolean; limit?: number; decimal?: boolean; list?: string }

export function Field({ label, value, onChange, required = true, limit, decimal, list }: TextProps) {
  return <label className="workspace-label">{label}
    <input aria-label={label} required={required} maxLength={limit} list={list} className="workspace-control"
      inputMode={decimal ? 'decimal' : 'text'} value={value} onChange={e => onChange(e.currentTarget.value)}/>
  </label>
}
