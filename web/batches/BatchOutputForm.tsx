import { useState } from 'react'
import { batchOutputSchema, type BatchPlan } from '../../shared/batches'
import { ApiError, saveBatchOutput } from '../api'
import { time } from '../format'
import { MaterialCheck } from './MaterialCheck'
import { deductionUnits } from '../../shared/recipeYield'
import { useMaterialCheck } from './useMaterialCheck'
import { displayDate } from './model'
import { OutputExpiry, useOutputExpiry } from './OutputExpiry'

type Props = {
  plan: BatchPlan; saved: (plan: BatchPlan) => void; initial?: number; busy: boolean; lock: (value: boolean) => void
  today: string; days?: number; expiry?: string; shortageReason?: string
}

function useOutput(props: Props) {
  const { plan, saved, initial, busy, lock } = props
  const [quantity, set] = useState(String(initial ?? plan.production?.startQuantity ?? plan.quantity))
  const [error, warn] = useState('')
  const dates = useOutputExpiry(props)
  const check = useMaterialCheck(plan, deductionUnits(plan, Number(quantity)), props.shortageReason)
  const result = batchOutputSchema.safeParse({ quantity: Number(quantity), review: dates.review, ...check.input })
  async function submit() {
    if (!result.success || !dates.review || !check.ready || busy) return
    lock(true)
    warn('')
    try { saved(await saveBatchOutput(plan.number, result.data)) }
    catch (err) {
      if (err instanceof ApiError && err.status === 409) check.refresh()
      warn(err instanceof ApiError ? err.message : 'Could not confirm output. Retry without changing the details.')
    } finally { lock(false) }
  }
  function change(value: string) {
    check.change('')
    set(value)
  }
  return { quantity, change, error, dates, check, ready: check.ready && result.success && !!dates.review, submit }
}

export function OutputSummary({ output }: Pick<BatchPlan, 'output'>) {
  if (!output) return null
  return <p role="status">
    {output.quantity} produced in the bakery · {displayDate(output.manufactured)}
    {output.completedAt && <> · {time(output.completedAt)} IST · {output.completedBy}</>}
    {' · Expires '}{displayDate(output.expiry)}
  </p>
}

export function BatchOutputForm(props: Props) {
  const { busy, plan } = props
  const { quantity, change, error, dates, check, ready, submit } = useOutput(props)
  return <form className="batch-details" onSubmit={event => { event.preventDefault(); void submit() }}>
    <label>Actual units produced
      <input type="number" min="1" max="999" required value={quantity} disabled={busy}
        onChange={event => change(event.target.value)}/>
    </label>
    <OutputExpiry state={dates} busy={busy}/>
    {plan.recipeRuns && !plan.production && <p className="batch-note">
      Confirming output deducts stock for {plan.quantity === 1 ? 'one planned unit' : 'all ' + plan.quantity + ' planned units'}, even if actual output differs.
      {plan.recipeRuns > 1 && ' If you used fewer recipes, choose Start first.'}
    </p>}
    <MaterialCheck check={check} busy={busy} fixed={!!plan.recipeRuns}/>
    <button className="secondary" disabled={busy || !ready}>{busy ? 'Saving…' : 'Confirm output'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
