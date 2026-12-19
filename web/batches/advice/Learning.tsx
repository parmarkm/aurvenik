import { ChevronDown } from 'lucide-react'
import { exclusion, type ForecastDay, type Learning } from '../../../shared/advice/learning'
import type { AdviceRow } from '../../../shared/advice/types'
import { businessDate, time } from '../../format'
import './learning.css'

const reasons = {
  late: 'Saved after the first sale',
  constrained: 'Limited or unverified availability',
  closed: 'No paid sales in the shop',
  event: 'Festival date',
}

function adjustment({ samples, base, adjustment, expected, validation }: Learning, festival: boolean) {
  if (festival) return 'Today is a festival date. Aurvenik skips the usual correction on these dates.'
  if (samples < 7) return 'Aurvenik needs at least 7 comparable days to adjust the forecast.'
  if (base < 5) return 'One unit would exceed the 20% adjustment limit. Today’s base forecast stands.'
  if (!adjustment) return 'The base forecast stands. A correction must reduce average error on the latest 3 comparable days.'
  const scores = validation ? ' from ' + units(validation.baseline) + ' to ' + units(validation.proposed) + ' units' : ''
  return 'Testing the correction on the last 3 comparable days reduced average error' + scores + '. Today’s forecast changes from '
    + base + ' to ' + expected + ' units, within the 20% limit.'
}

const units = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 })

function Scores({ data }: { data: Learning }) {
  const { meanError, baseError, samples } = data
  if (meanError === undefined || baseError === undefined) return <p>No comparable days to score yet.</p>
  return <>
    <dl className="learning-scores">
      <div><dt>Scored days</dt><dd>{samples}</dd></div>
      <div><dt>Forecast error</dt><dd>{units(meanError)}</dd></div>
      <div><dt>Base error</dt><dd>{units(baseError)}</dd></div>
    </dl>
    <p>Saved forecasts compared with paid sales in units per day. Lower is better. The base is the estimate before correction.</p>
  </>
}

function Day({ day, bakery }: { day: ForecastDay; bakery: boolean }) {
  const skipped = exclusion(day)
  return <details className="learning-day">
    <summary className="workspace-disclosure">
      <time dateTime={day.day}>{businessDate(day.day)}</time>
      <span>{day.forecast} forecast · {day.sold} sold</span>
      <ChevronDown size={16} aria-hidden="true"/>
      {skipped && <small>Excluded · {reasons[skipped]}</small>}
    </summary>
    <dl>
      <div><dt>Forecast saved</dt><dd>{time(day.capturedAt)} IST</dd></div>
      <div><dt>Base forecast</dt><dd>{day.base}</dd></div>
      {bakery && <>
        <div><dt>Suggested extra units</dt><dd>{day.suggested}</dd></div>
        <div><dt>Chef’s plan</dt><dd>{day.planned}</dd></div>
        <div><dt>Actual output</dt><dd>{day.produced}</dd></div>
        <div><dt>Approved waste</dt><dd>{day.waste}</dd></div>
      </>}
    </dl>
  </details>
}

function History({ history, bakery }: { history: ForecastDay[]; bakery: boolean }) {
  const entry = (day: ForecastDay) => <Day key={day.day} day={day} bakery={bakery}/>
  return <div className="learning-history">
    <h4>Saved forecasts · Last 28 days</h4>
    {history.slice(0, 7).map(entry)}
    {history.length > 7 && <details>
      <summary className="workspace-disclosure">Earlier days ({history.length - 7})</summary>
      {history.slice(7).map(entry)}
    </details>}
  </div>
}

export function ForecastAccuracy({ row, expanded }: { row: AdviceRow; expanded?: boolean }) {
  const { learning, capturedAt, openingForecast } = row
  const change = learning?.adjustment ?? 0
  return <details className="advice-learning" open={expanded}>
    <summary className="workspace-disclosure">Forecast accuracy
      {change !== 0 && <span>{change > 0 && '+'}{change} today</span>}
    </summary>
    {capturedAt && openingForecast !== undefined && <p>
      Today’s first forecast was <strong>{openingForecast} {openingForecast === 1 ? 'unit' : 'units'}</strong> at {time(capturedAt)} IST.
      This figure stays fixed for comparison with sales.
    </p>}
    {learning?.history.length ? <>
      <Scores data={learning}/>
      <p>{adjustment(learning, !!row.festival)}</p>
      <History history={learning.history} bakery={row.mode === 'batch'}/>
    </> : <p>No completed forecasts yet. After the day ends, compare each saved forecast with paid sales here.</p>}
  </details>
}
