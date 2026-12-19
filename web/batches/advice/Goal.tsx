import { useState } from 'react'
import { targetValue } from './projection'

type Props = {
  value: string; update: (text: string) => void; busy: boolean; adjusted: boolean
  calculate: (target?: number) => void; changed: boolean
}

export function useGoal(target: number) {
  const [input, update] = useState<string>()
  const value = input ?? (target <= 9999 ? String(target) : '')
  const changed = input !== undefined && targetValue(input) !== target
  return { value, changed, update }
}

export function Goal({ value, update, busy, adjusted, calculate, changed }: Props) {
  const target = targetValue(value)
  const invalid = target === undefined
  return <form className="advice-goal" onSubmit={event => {
    event.preventDefault()
    if (changed && !invalid && !busy) calculate(target)
  }}>
    <div>
      <label>Sales target today
        <input className="workspace-control" inputMode="numeric" value={value} aria-invalid={changed && invalid}
          disabled={busy} onChange={e => update(e.target.value)} placeholder="Units"/>
      </label>
      <button className="secondary" disabled={!changed || busy || invalid}>Recalculate</button>
      {adjusted && <button className="secondary" type="button" onClick={() => calculate()} disabled={busy}>Use forecast</button>}
    </div>
    {changed && invalid ? <p role="alert">Enter 0 to 9,999 whole units.</p> :
      <p>Full day, including sales so far. {changed ? 'Recalculate to see the change.' :
        adjusted ? 'Switching products clears this target.' : 'Try another target without saving.'}</p>}
  </form>
}
