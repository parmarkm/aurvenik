type Props = { label: string; hint: string; checked: boolean; toggle: () => void }

export function Switch({label, hint, checked, toggle}: Props) {
  return <div className="switch-row">
    <div><h3>{label}</h3><p>{hint}</p></div>
    <button type="button" aria-label={label} role="switch" aria-checked={checked} onClick={toggle}>
      <span/>
    </button>
  </div>
}
