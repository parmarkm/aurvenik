import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, ClipboardList, Search } from 'lucide-react'
import type { Forecast } from '../../../shared/planning/forecast'
import type { AlertFilter } from '../../../shared/planning/prompt'
import type { MaterialBook } from '../../api'
import { businessDate } from '../../format'
import { materialQuantity } from '../stockAction'
import type { Workspace } from '../useStockWorkspace'
import { Calendar } from './Calendar'
import { AlertDetails, type Detail } from './AlertDetails'
import { findRows, labels, match, reasons } from './selection'
import { deliveryGroups, draftIndent, due } from './routeAlert'
import './alerts.css'

type Props = { book: MaterialBook; nav: Workspace; refresh: () => void }
type Feed = Props & { forecast: Forecast }
type Filters = { forecast: Forecast; filter: AlertFilter; select: (filter: AlertFilter) => void }
const metrics = ['attention', 'urgent', 'risk', 'expiry'] as const

function Metrics({ forecast, filter, select }: Filters) {
  return <div className="workspace-card stock-summary forecast-summary">
    {metrics.map(key => <button key={key} aria-pressed={key === filter} onClick={() => select(key)}>
      {labels[key]}<strong>{forecast.rows.filter(match[key]).length}</strong>
    </button>)}
  </div>
}

function Due({ forecast, nav }: Pick<Feed, 'forecast' | 'nav'>) {
  const ready = due(forecast.rows)
  const byDate = deliveryGroups(ready, forecast.today)
  if (!ready.length) return null
  if (byDate.size === 1) return <button className="primary" onClick={() => draftIndent(ready, forecast.today, nav)}>
    <ClipboardList size={17}/>Draft all due ({ready.length})
  </button>
  return <select className="workspace-control" aria-label="Draft indent by delivery date" value=""
    onChange={event => draftIndent(byDate.get(event.target.value) ?? [], forecast.today, nav)}>
    <option value="" disabled>Draft by delivery date</option>
    {[...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, group]) =>
      <option key={date} value={date}>{businessDate(date)} ({group.length})</option>)}
  </select>
}

function Heading({ book, forecast, nav, refresh }: Feed) {
  const [calendar, show] = useState(nav.target.alerts?.calendar ? nav.target.alerts : undefined)
  return <div className="material-line forecast-heading">
    <div><h2>Stock alerts</h2><p>{businessDate(forecast.today)} · {forecast.rows.length} materials tracked · Next 30 days or longer</p></div>
    <div className="material-tools">
      {book.calendar && <button className="secondary" onClick={() => show({ filter: 'cycle' })}>
        <CalendarDays size={17}/>Festivals and seasons
      </button>}
      <Due forecast={forecast} nav={nav}/>
    </div>
    {calendar && book.calendar && <Calendar {...book.calendar} request={calendar.period} close={() => show(undefined)} refresh={refresh}/>}
  </div>
}

function Entry(props: Detail & { initial: boolean }) {
  const { item, row, today } = props
  const [open, expand] = useState(props.initial)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (open) trigger.current?.scrollIntoView({ block: 'start' }) }, [open])
  const { shortage, quantity, orderBy, urgent, covered } = row.plan
  const date = (day: string) => day === today ? 'Today' : businessDate(day)
  return <li>
    <button ref={trigger} className="forecast-grid" aria-label={'Forecast for ' + item.name} aria-expanded={open} onClick={() => expand(!open)}>
      <span><strong>{item.name}</strong><small>{row.code} · <span data-alert={row.attention}>{reasons(row)}</span></small></span>
      <span><small>Available</small>{materialQuantity(row.available, item.kind)}</span>
      <span><small>Shortage date</small>{shortage ? date(shortage) : '—'}</span>
      <span data-alert={urgent}><small>Order by</small>{orderBy ? date(orderBy) : urgent ? 'Review now' : '—'}</span>
      <span className="stock-state"><small>Suggested</small>
        {quantity ? materialQuantity(quantity, item.kind) : covered ? 'Follow up' : '—'}
      </span>
      <ChevronDown size={17}/>
    </button>
    {open && <AlertDetails {...props}/>}
  </li>
}

function List({ book, nav, forecast, filter, select }: Feed & Filters) {
  const [text, search] = useState(nav.target.alerts?.item ?? '')
  const [limit, more] = useState(25)
  const found = findRows(book.items, forecast.rows, filter, text)
  return <section className="workspace-card stock-list forecast-list">
    <div className="stock-search">
      <label><Search size={17}/><input type="search" className="workspace-control" aria-label="Search forecasts"
        placeholder="Search material, code or barcode" value={text} onChange={e => search(e.target.value)}/></label>
      <select aria-label="Alert type" className="workspace-control" value={filter} onChange={e => select(e.target.value as AlertFilter)}>
        {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <div className="material-line"><span>{Math.min(limit, found.length)} of {found.length} shown · Select a material to check the estimate</span>
      <button onClick={() => { search(''); select('all') }}>Show all tracked</button></div>
    <div className="forecast-grid stock-head">
      <span>Material</span><span>Available</span><span>Shortage date</span><span>Order by</span><span>Suggested</span>
    </div>
    <ul>{found.slice(0, limit).map(({ item, row }) => <Entry key={item.code} item={item} row={row} nav={nav}
      today={forecast.today} initial={item.code === nav.target.alerts?.item}/>)}</ul>
    {!found.length && <p>{empty(filter, text, forecast.rows.length)}</p>}
    {found.length > limit && <button className="secondary" onClick={() => more(limit + 25)}>Show more forecasts</button>}
  </section>
}

function empty(filter: AlertFilter, text: string, count: number) {
  if (!count || text) return 'No tracked match. Record stock, link a recipe or set purchase planning on the material.'
  if (filter === 'credit') return 'No proposed purchase has enough recorded supplier credit. Check supplier terms, quotes and bills.'
  if (filter === 'cycle') return 'Enter past and upcoming dates in Festivals and seasons to compare the same periods.'
  return 'No materials match this alert. Check all tracked materials for estimates.'
}

export function Alerts(props: Props) {
  const [filter, select] = useState<AlertFilter>(props.nav.target.alerts?.filter ?? 'attention')
  const { forecast } = props.book
  if (!forecast) return <p role="status">Refresh inventory to load the stock forecast.</p>
  return <>
    <Heading {...props} forecast={forecast}/>
    <Metrics forecast={forecast} filter={filter} select={select}/>
    <List {...props} forecast={forecast} filter={filter} select={select}/>
  </>
}
