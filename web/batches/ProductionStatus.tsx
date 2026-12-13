import { useState, type FormEvent } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { readyTimeSchema } from '../../shared/productionSchedule'
import { saveProductionSchedule } from '../api'
import { businessDate, time } from '../format'

function istInput(value?: string) {
  if (!value) return ''
  return new Date(Date.parse(value) + 330 * 60_000).toISOString().slice(0, 16)
}

type Props = { plan: BatchPlan; suggested?: string; editable: boolean; saved: (plan: BatchPlan) => void }

function ScheduleForm({ plan, suggested, saved }: Props) {
  const [ready, setReady] = useState(() => istInput(suggested ?? plan.production?.expectedReadyAt))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const expectedReadyAt = ready + '+05:30'
  const valid = readyTimeSchema.safeParse(expectedReadyAt).success

  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    try {
      saved(await saveProductionSchedule(plan.number, { expectedReadyAt, revision: plan.production?.revision ?? 0 }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save production status.')
    } finally { setBusy(false) }
  }

  return <form className="batch-details" onSubmit={confirm}>
    <label>Expected ready time (IST)
      <input required type="datetime-local" value={ready} onChange={event => setReady(event.target.value)} />
    </label>
    <button className="secondary" disabled={!valid || busy}>{plan.production ? 'Update ready time' : 'Start production'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}

export function ProductionStatus(props: Props) {
  const { plan, editable } = props
  const ready = plan.production?.expectedReadyAt
  return <section aria-label="Production status">
    <p>{plan.output ? 'Completed' : plan.production ? 'In progress' : 'Planned'}
      {!plan.output && ready && <> · Expected {businessDate(ready)}, {time(ready)}</>}
    </p>
    {editable && !plan.output && <ScheduleForm {...props}/>}
  </section>
}
