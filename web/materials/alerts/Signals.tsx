import type { CycleContext } from '../../../shared/planning/cycles'
import type { Outlook } from '../../../shared/planning/forecast'
import { businessDate } from '../../format'
import { priceText } from '../prices/priceData'
import { materialQuantity } from '../stockAction'
import type { Detail } from './AlertDetails'

type Props = Pick<Detail, 'row' | 'item'>

function periodEffect({ factor, demandSamples, previousPeriods }: CycleContext) {
  if (!previousPeriods) return 'No matching activity yet'
  if (!demandSamples) return 'Too little history to adjust demand'
  const percent = Math.round(100 * (factor - 1))
  return percent ? (percent > 0 ? '+' : '') + percent + '% demand signal' : 'No change in demand'
}

function Period({ period }: { period: CycleContext }) {
  const { name, start, end, lastStockout, lastExpensive } = period
  return <li>
    <strong>{name}</strong> · {businessDate(start)}{start !== end && ' – ' + businessDate(end)}
    <p>{periodEffect(period)}
      {lastStockout && ' · Last stockout ' + businessDate(lastStockout)}
      {lastExpensive && ' · High price ' + businessDate(lastExpensive.day)}</p>
  </li>
}

export function Patterns({ row, item }: Props) {
  const { lastStockout, latestPrice, typicalPrice, highPrice, lastExpensive, contexts } = row.cycles
  const price = (value: number) => priceText(value) + (item.kind === 'ingredient' ? '/kg' : '/unit')
  return <section>
    <h4>Price and seasonal history</h4>
    {latestPrice ? <p data-alert={highPrice}>Last purchase {price(latestPrice.rate)} · {businessDate(latestPrice.day)}
      {typicalPrice && ' · Previous median ' + price(typicalPrice)}</p> : <p>No purchase prices yet.</p>}
    {lastExpensive && <p>Last price spike {businessDate(lastExpensive.day)} · {price(lastExpensive.rate)}</p>}
    <p>{lastStockout ? 'Last stockout at day end · ' + businessDate(lastStockout) : 'No recorded day-end stockout.'}</p>
    {!!contexts.length && <ul className="forecast-periods">
      {contexts.map(period => <Period key={[period.type, period.name, period.start].join(':')} period={period}/>)}
    </ul>}
  </section>
}

type Trend = Outlook['trend']['usage']
function TrendLine({ series, label, format }: { series: Trend; label: string; format: (n: number) => string }) {
  return <div>
    <span>{label}</span><strong>{format(series.recent)}</strong>
    <small>{series.prior === undefined ? 'No baseline' : 'vs ' + format(series.prior)}</small>
  </div>
}

export function Trends({ row, item }: Props) {
  const { trend } = row
  const format = (n: number) => materialQuantity(Math.round(n * 10) / 10, item.kind)
  return <section>
    <h4>Daily demand</h4>
    <p>Last 7 days vs prior 3 weeks, where recorded</p>
    <div className="forecast-rates">
      <TrendLine series={trend.usage} label="Used" format={format}/>
      <TrendLine series={trend.sold} label="Sold equivalent" format={format}/>
      <div><span>Estimate</span><strong>{format(trend.rate)}</strong><small>Before seasons</small></div>
    </div>
    <p>{trend.samples < 7 && 'Limited history. '}Usage and sales are blended to avoid counting the same material twice.</p>
    {row.planned > 0 && <p>Unstarted batches require {format(row.planned)} today.</p>}
  </section>
}

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

export function Week({ row, item }: Props) {
  const max = Math.max(...row.week.map(d => d.closing), 1)
  return <section>
    <h4>Estimated closing stock · {item.kind === 'ingredient' ? 'g' : 'units'}</h4>
    <div className="forecast-week">
      {row.week.map(({ day, closing, unmet }) => <div key={day} data-alert={unmet > 0}>
        <span>{shortDate.format(new Date(day))}</span>
        <span className="forecast-bar"><i style={{ width: (closing / max * 100) + '%' }}/></span>
        <strong>{unmet ? Math.ceil(unmet) + ' short' : Math.floor(closing)}</strong>
      </div>)}
    </div>
  </section>
}
