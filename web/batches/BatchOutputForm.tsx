import { useState } from 'react'
import { batchOutputSchema, type BatchPlan } from '../../shared/batches'
import { ApiError, saveBatchOutput } from '../api'
import { displayDate } from './model'

type Props = { plan: BatchPlan; saved: (plan: BatchPlan) => void; initial?: number }

export function BatchOutputForm({ plan, saved, initial }: Props) {
  const [quantity, change] = useState(String(initial ?? plan.quantity))
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const result = batchOutputSchema.safeParse({ quantity: Number(quantity) })
  async function submit() {
    if (!result.success || busy) return
    wait(true)
    warn('')
    try { saved(await saveBatchOutput(plan.number, result.data.quantity)) }
    catch (err) { warn(err instanceof ApiError ? err.message : 'Could not confirm output. Retry with the same quantity.') }
    finally { wait(false) }
  }
  if (plan.output) return <p role="status">
    {plan.output.quantity} produced in the bakery · {displayDate(plan.output.manufactured)} · Expires {displayDate(plan.output.expiry)}
  </p>
  return <form className="batch-details" onSubmit={event => { event.preventDefault(); void submit() }}>
    <label>Actual units produced
      <input type="number" min="1" max="999" required value={quantity} disabled={busy}
        onChange={event => change(event.target.value)}/>
    </label>
    <button className="secondary" disabled={busy || !result.success}>{busy ? 'Saving…' : 'Confirm output'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
