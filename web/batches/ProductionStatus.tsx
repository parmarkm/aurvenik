import { useState, type FormEvent } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { productionScheduleSchema, stages, type ProductionStage } from '../../shared/productionSchedule'
import { ApiError, saveProductionSchedule } from '../api'
import { businessDate, time } from '../format'
import { MaterialCheck } from './MaterialCheck'
import { startIssue } from './runSize'
import { RecipeQuantity, RunSummary } from './RecipeQuantity'
import { useMaterialCheck } from './useMaterialCheck'

function istInput(value?: string) {
  if (!value) return ''
  return new Date(Date.parse(value) + 330 * 60_000).toISOString().slice(0, 16)
}

type Props = {
  shortageReason?: string
  plan: BatchPlan; stage?: ProductionStage; suggested?: string; startQuantity?: number; editable: boolean; busy: boolean; lock: (value: boolean) => void; saved: (plan: BatchPlan) => void
}

function useSchedule({ plan, suggested, stage: proposed, startQuantity, shortageReason }: Props) {
  const [ready, setReady] = useState(() => istInput(suggested ?? plan.production?.expectedReadyAt))
  const [stage, setStage] = useState<string>(proposed ?? plan.production?.stage ?? stages[0])
  const stageChanged = stage !== (plan.production?.stage ?? stages[0])
  const [units, setUnits] = useState(String(startQuantity ?? plan.quantity))
  const issue = startIssue(plan, Number(units))
  const check = useMaterialCheck(plan, issue ? 0 : Number(units), shortageReason)
  const parsed = productionScheduleSchema.safeParse({
    ...(stageChanged && { stage }),
    expectedReadyAt: ready + '+05:30', revision: plan.production?.revision ?? 0,
    ...(plan.production || Number(units) === plan.quantity ? {} : { startQuantity: Number(units) }),
    ...check.input,
  })
  const input = parsed.success && check.ready && !issue ? parsed.data : undefined
  function change(value: string) {
    check.change('')
    setUnits(value)
  }
  return { stage, stageChanged, setStage, ready, setReady, units, change, issue, check, input }
}

function useScheduleSave(props: Props) {
  const state = useSchedule(props)
  const { busy } = props
  const [error, setError] = useState('')
  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (!state.input || busy) return
    props.lock(true)
    setError('')
    try {
      props.saved(await saveProductionSchedule(props.plan.number, state.input))
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) state.check.refresh()
      setError(cause instanceof ApiError ? cause.message : 'Could not save production status. Retry without changing the details.')
    } finally { props.lock(false) }
  }
  return { ...state, busy, error, confirm }
}

type Start = Pick<ReturnType<typeof useScheduleSave>, 'units' | 'change' | 'issue' | 'busy'> & { plan: BatchPlan }

function StartUnits({ plan, units, change, issue, busy }: Start) {
  const remaining = plan.quantity - Number(units)
  return <>
    {plan.recipeRuns ? <>
      <RecipeQuantity label="Units to start" yieldUnits={plan.yieldUnits} units={units} change={change}
        limit={plan.quantity} issue={issue} disabled={busy}/>
      {plan.yieldUnits && !issue && <RunSummary quantity={Number(units)} size={plan.yieldUnits}/>}
    </> : <label>Units to start
      <input required type="number" min="1" max={plan.quantity} value={units} disabled={busy}
        onChange={event => change(event.target.value)}/>
    </label>}
    {issue ? <p role="alert" className="batch-error">{issue}</p> :
      remaining > 0 && <p>Plan the remaining {remaining} {remaining === 1 ? 'unit' : 'units'} separately.</p>}
  </>
}

function ScheduleForm(props: Props) {
  const { plan } = props
  const { ready, setReady, units, change, issue, check, input, busy, error, confirm, stage, stageChanged, setStage } = useScheduleSave(props)
  return <form className="batch-details" onSubmit={confirm}>
    {!plan.production && <StartUnits plan={plan} units={units} change={change} issue={issue} busy={busy}/>}
    <label>Production stage
      <select disabled={busy} value={stage} onChange={event => setStage(event.target.value)}>
        {stages.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
    <label>Expected ready time (IST)
      <input required type="datetime-local" value={ready} disabled={busy} onChange={event => setReady(event.target.value)} />
    </label>
    {!issue && <MaterialCheck check={check} busy={busy}/>}
    <button className="secondary" disabled={!input || busy}>{!plan.production ? 'Start production' : stageChanged ? 'Update production' : 'Update ready time'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}

export function ProductionStatus(props: Props) {
  const { plan, editable } = props
  const ready = plan.production?.expectedReadyAt
  return <section aria-label="Production status">
    <p>{plan.output ? 'Completed' : plan.production ? plan.production.stage ?? 'In progress' : 'Planned'}
      {!plan.output && ready && <> · Expected {businessDate(ready)}, {time(ready)}</>}
    </p>
    {plan.production && <p className="batch-note">
      {plan.materialUse ? <>Stock deducted for {plan.materialUse.quantity} {plan.materialUse.quantity === 1 ? 'unit' : 'units'}. Output won’t deduct it again.</>
        : 'No material deductions recorded for this start.'}
    </p>}
    {editable && !plan.output && <ScheduleForm {...props}/>}
  </section>
}
