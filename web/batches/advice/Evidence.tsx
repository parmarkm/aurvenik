import type { AdviceRow } from '../../../shared/advice/types'

type Props = { row: AdviceRow }
const span = (n: number) => n === 1 ? '1 day' : n + ' days'
const average = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 })

function Sales({ demand }: { demand: AdviceRow['demand'] }) {
  const { recent, previous, days, sellingDays, weekday, event } = demand
  if (!days) return <p>No completed sales days yet. Enter a target to estimate today’s requirements.</p>
  return <>
    <p>Sales on {sellingDays} of {days} completed {days === 1 ? 'day' : 'days'}. Confidence reflects the amount of history.</p>
    <dl>
      <div><dt>Recent daily average ({span(Math.min(days, 7))})</dt><dd>{average(recent)}</dd></div>
      {days > 7 && <div><dt>Prior daily average ({span(Math.min(7, days - 7))})</dt><dd>{average(previous)}</dd></div>}
      {weekday !== undefined && <div><dt>Same weekday average</dt><dd>{average(weekday)}</dd></div>}
      {event && <div><dt>{event.name} average ({span(event.days)})</dt><dd>{average(event.average)}</dd></div>}
    </dl>
  </>
}

function Coverage({ row }: Props) {
  return <>
    <dl>
      <div><dt>Full-day target</dt><dd>{row.target}</dd></div>
      <div><dt>Already sold</dt><dd>{row.demand.soldToday}</dd></div>
      {row.mode === 'batch' && <>
        <div><dt>Reserved for orders</dt><dd>{row.reserved}</dd></div>
        <div><dt>Free at outlet</dt><dd>{row.outlet}</dd></div>
        <div><dt>Free at bakery</dt><dd>{row.bakery}</dd></div>
        <div><dt>In transit</dt><dd>{row.inTransit}</dd></div>
        <div><dt>In progress for today</dt><dd>{row.inProgress}</dd></div>
        <div><dt>Planned today</dt><dd>{row.planned}</dd></div>
      </>}
      <div><dt>Still needed</dt><dd>{row.gap}</dd></div>
    </dl>
    {row.mode === 'batch' && <p>Approved waste reported in the last 7 days · {row.waste} {row.waste === 1 ? 'unit' : 'units'}</p>}
  </>
}

export function Evidence({ row }: Props) {
  return <details className="advice-evidence">
    <summary className="workspace-disclosure">How the estimate was calculated</summary>
    <Sales demand={row.demand}/>
    <Coverage row={row}/>
  </details>
}
