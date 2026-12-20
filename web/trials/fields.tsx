import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { businessDate, time } from '../format'

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string }
type Choice = SelectHTMLAttributes<HTMLSelectElement> & { label: string }

export function Field({ label, ...props }: FieldProps) {
  return <label className="workspace-label">{label}
    <input className="workspace-control" {...props}/>
  </label>
}

export function Choice({ label, ...props }: Choice) {
  return <label className="workspace-label">{label}
    <select className="workspace-control" {...props}/>
  </label>
}

export function Check({ label, ...props }: FieldProps) {
  return <label className="trial-check">
    <input type="checkbox" {...props}/>{label}
  </label>
}

type Note = { label: string; name: string; required?: boolean; initial?: string }

export function Note({ label, name, required, initial }: Note) {
  return <label className="workspace-label">{label}
    <textarea className="workspace-control" name={name} rows={3} defaultValue={initial} required={required}/>
  </label>
}

export function Facts({ values }: { values: Record<string, ReactNode> }) {
  return <dl className="trial-facts">
    {Object.entries(values).map(([key, value]) => value != null && value !== '' &&
      <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
  </dl>
}

export function Missing({ title, reasons }: { title: string; reasons: string[] }) {
  if (!reasons.length) return null
  return <div className="workspace-error">
    <strong>{title}</strong>
    <ul>{reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
  </div>
}

export function stamp(iso: string) {
  return businessDate(iso) + ' · ' + time(iso) + ' IST'
}

export function entry(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}

export function optionalNumber(data: FormData, key: string) {
  const value = entry(data, key)
  return value ? Number(value) : undefined
}

export function metricTitle(key: string) {
  if (key === 'northIndianFamiliarity') return 'North Indian familiarity'
  return key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, c => ' ' + c.toLowerCase())
}
