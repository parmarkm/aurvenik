import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import './recipeQuantity.css'

type Props = {
  label: string; units: string; change: (value: string) => void; yieldUnits?: number
  limit?: number; disabled?: boolean; issue?: string
}

// For a partial run typed by hand or suggested by AI, offer its adjacent whole recipes.
export function neighbors(units: number, size: number, limit: number) {
  const previous = Math.min(Math.floor(limit / size), Math.ceil(units / size) - 1) * size
  const next = Math.max(1, Math.floor(units / size) + 1) * size
  return { previous: previous >= size ? previous : undefined, next: next <= limit ? next : undefined }
}

export function RecipeQuantity({ label, units, change, yieldUnits, limit = 999, disabled, issue }: Props) {
  const id = useId()
  const size = yieldUnits ?? 1
  const { previous, next } = neighbors(Number(units), size, limit)
  return <div className="recipe-quantity">
    <label htmlFor={id}>{label}</label>
    <div>
      <button type="button" aria-label="Remove one recipe" onClick={() => change(String(previous))}
        disabled={disabled || !previous || !yieldUnits}><Minus size={16}/></button>
      <input id={id} type="number" inputMode="numeric" value={units} min={size} max={limit} step={size}
        disabled={disabled || !yieldUnits} aria-invalid={!!issue} onChange={event => change(event.target.value)}/>
      <button type="button" aria-label="Add one recipe" onClick={() => change(String(next))}
        disabled={disabled || !next || !yieldUnits}><Plus size={16}/></button>
    </div>
  </div>
}

export function RunSummary({ quantity, size }: { quantity: number; size: number }) {
  const runs = quantity / size
  const valid = Number.isInteger(runs) && runs > 0 && quantity <= 999
  return <p className="run-summary" aria-live="polite">
    <span>Minimum {size} {size === 1 ? 'unit' : 'units'}</span>
    {valid && <strong>{runs} × {size} = {quantity} {quantity === 1 ? 'unit' : 'units'}</strong>}
  </p>
}
