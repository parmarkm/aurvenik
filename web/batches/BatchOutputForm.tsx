import { useState } from 'react'
import { batchOutputSchema, type BatchPlan } from '../../shared/batches'
import { ApiError, saveBatchOutput } from '../api'
import { MaterialCheck } from './MaterialCheck'
import { useMaterialCheck } from './useMaterialCheck'
import { displayDate } from './model'

type Props = { plan: BatchPlan; saved: (plan: BatchPlan) => void; initial?: number; busy?: boolean; lock?: (value: boolean) => void }

function useOutput({ plan, saved, initial, busy, lock }: Props) {
  const [quantity, set] = useState(String(initial ?? plan.production?.startQuantity ?? plan.quantity))
  const [error, warn] = useState('')
  const check = useMaterialCheck(plan, Number(quantity))
  const result = batchOutputSchema.safeParse({ quantity: Number(quantity), ...check.input })
  async function submit() {
    if (!result.success || !check.ready || busy) return
    lock?.(true)
    warn('')
    try { saved(await saveBatchOutput(plan.number, result.data)) }
    catch (err) {
      if (err instanceof ApiError && err.status === 409) check.refresh()
      warn(err instanceof ApiError ? err.message : 'Could not confirm output. Retry without changing the details.')
    } finally { lock?.(false) }
  }
  function change(value: string) {
    check.change('')
    set(value)
  }
  return { quantity, change, error, busy: !!busy, check, ready: check.ready && result.success, submit }
}

export function BatchOutputForm(props: Props) {
  const { plan } = props
  const { quantity, change, error, busy, check, ready, submit } = useOutput(props)
  if (plan.output) return <p role="status">
    {plan.output.quantity} produced in the bakery · {displayDate(plan.output.manufactured)} · Expires {displayDate(plan.output.expiry)}
  </p>
  return <form className="batch-details" onSubmit={event => { event.preventDefault(); void submit() }}>
    <label>Actual units produced
      <input type="number" min="1" max="999" required value={quantity} disabled={busy}
        onChange={event => change(event.target.value)}/>
    </label>
    <MaterialCheck check={check} busy={busy}/>
    <button className="secondary" disabled={busy || !ready}>{busy ? 'Saving…' : 'Confirm output'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
