type PickProps = {
  label: string; value?: string; onChange: (value: string) => void; options: Record<string, string>; disabled?: boolean
}

export function Choice({ label, options, value, onChange, disabled }: PickProps) {
  return <label className="workspace-label">{label}
    <select aria-label={label} className="workspace-control" disabled={disabled} required
      value={value ?? ''} onChange={e => onChange(e.currentTarget.value)}>
      <option value="">Choose…</option>
      {Object.entries(options).map(([code, title]) => <option value={code} key={code}>{title}</option>)}
    </select>
  </label>
}
