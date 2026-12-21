import type { ComponentProps } from 'react'
import { states } from '../../shared/siteOptions'

export function Input({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return <label className="workspace-label">{label}
    <input required className="workspace-control" autoComplete="off" {...props}/>
  </label>
}

type Choices = { label: string; options: Record<string, string> }
export function Select({ label, options, ...props }: ComponentProps<'select'> & Choices) {
  return <label className="workspace-label">{label}
    <select className="workspace-control" required {...props}>
      {Object.entries(options).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  </label>
}

export const stateNames = Object.fromEntries([
  ['', 'Select state'], ...Object.entries(states).sort().map(([code, state]) => [code, code + ' · ' + state]),
])
