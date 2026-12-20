import { useId, useState, type FormEvent } from 'react'
import type { PlanningPeriod } from '../../../shared/planning/calendar'
import { newId } from '../../operation'
import { putPeriod, type PeriodDraft } from './calendarDraft'

type Props = {
  periods: PlanningPeriod[]
  current?: PeriodDraft
  save: (periods: PlanningPeriod[]) => void
  back: () => void
}

function PeriodFields({ periods, current }: Pick<Props, 'periods' | 'current'>) {
  const [type, select] = useState<string>(current?.type ?? 'festival')
  const names = new Set(periods.filter(row => row.type === type).map(row => row.name))
  const list = useId()
  return <div className="period-fields">
    <label className="workspace-label">Period type
      <select name="type" className="workspace-control" value={type} onChange={e => select(e.target.value)}>
        <option value="festival">Festival</option><option value="season">Season</option>
      </select>
    </label>
    <label className="workspace-label">Period name
      <input name="name" className="workspace-control" required maxLength={64} defaultValue={current?.name}
        autoFocus list={list} placeholder={type === 'festival' ? 'Diwali' : 'Monsoon'}/>
      <datalist id={list}>{[...names].map(name => <option key={name} value={name}/>)}</datalist>
    </label>
    <label className="workspace-label">First day
      <input className="workspace-control" type="date" name="start" required defaultValue={current?.start}/>
    </label>
    <label className="workspace-label">Last day
      <input className="workspace-control" type="date" name="end" defaultValue={current?.end}/>
    </label>
  </div>
}

export function PeriodEditor({ periods, current, save, back }: Props) {
  const [error, warn] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = putPeriod(periods, current?.id ?? newId(), new FormData(event.currentTarget))
    if (!result.success) return warn(result.error.issues[0].message)
    save(result.data)
  }
  return <form className="workspace-stack" onSubmit={submit}>
    <p>Use the same name and type each year. Add separate dates for last year and this year.</p>
    <PeriodFields periods={periods} current={current}/>
    <p>Include both dates. For a single day, leave the last day blank.</p>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <div className="actions">
      <button type="button" className="secondary" onClick={back}>Cancel</button>
      <button className="primary">{current?.id ? 'Update period' : 'Add to calendar'}</button>
    </div>
  </form>
}
