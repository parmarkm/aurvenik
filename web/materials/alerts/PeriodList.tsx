import { CalendarDays, Pencil, Trash2 } from 'lucide-react'
import { calendarLimit, type PlanningPeriod } from '../../../shared/planning/calendar'
import { businessDate } from '../../format'
import type { calendarChanges } from './calendarDraft'

type Changes = ReturnType<typeof calendarChanges>
type Actions = { edit: (period?: PlanningPeriod) => void; remove: (id: string) => void }

function Summary({ period }: { period: PlanningPeriod }) {
  const { name, type, start, end } = period
  return <div>
    <strong>{name}</strong>
    <p>{type === 'festival' ? 'Festival' : 'Season'} · {businessDate(start)}{start !== end && ' – ' + businessDate(end)}</p>
  </div>
}

function Entry({ period, edit, remove }: Actions & { period: PlanningPeriod }) {
  const label = period.name + ' ' + businessDate(period.start)
  return <li>
    <Summary period={period}/>
    <button aria-label={'Edit ' + label} onClick={() => edit(period)}><Pencil size={17}/></button>
    <button aria-label={'Remove ' + label} onClick={() => remove(period.id)}><Trash2 size={17}/></button>
  </li>
}

type Props = Actions & { periods: PlanningPeriod[]; editable: boolean }

export function PeriodList({ periods, editable, ...actions }: Props) {
  return <>
    <p>Compare stock, prices and demand across years. For a moving festival like Diwali, enter each year’s dates under the same name.</p>
    {editable ? <button className="secondary" disabled={periods.length >= calendarLimit} onClick={() => actions.edit()}>
      <CalendarDays size={17}/>Add period
    </button> : <p>Only the Owner and Executive Chef can edit these dates.</p>}
    {periods.length >= calendarLimit && <p>The calendar holds up to {calendarLimit} periods.</p>}
    {!periods.length ? <p className="calendar-empty">No festivals or seasons added yet.</p> :
      <ul className="period-list" aria-label="Calendar periods">
        {periods.toReversed().map(period => editable ? <Entry key={period.id} period={period} {...actions}/>
          : <li key={period.id}><Summary period={period}/></li>)}
      </ul>}
  </>
}

export function PeriodReview({ changes }: { changes: Changes }) {
  return <>
    <p>These dates will apply to material forecasts across the business. Stock and orders will stay unchanged.</p>
    <ul className="period-list" aria-label="Calendar changes">
      {changes.map(({ action, period, previous }) => <li key={period.id}>
        <div>
          <small>{action}</small>
          {previous && <del><Summary period={previous}/></del>}
          <Summary period={period}/>
        </div>
      </li>)}
    </ul>
  </>
}
