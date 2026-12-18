import { useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { businessDate, money } from '../../format'
import { priceText, type DayRate } from './priceData'
import { nearestDay, pricePlot } from './pricePlot'

type Selection = { days: DayRate[]; at: number; choose: (index: number) => void }

function Cursor({ days, at, choose }: Selection) {
  return <div className="price-cursor">
    <button aria-label="Previous invoice date" disabled={at === 0} onClick={() => choose(at - 1)}><ChevronLeft size={18}/></button>
    <span aria-live="polite">{businessDate(days[at].day)} · <b>{priceText(days[at].rate)}</b></span>
    <button aria-label="Next invoice date" disabled={at === days.length - 1} onClick={() => choose(at + 1)}><ChevronRight size={18}/></button>
  </div>
}

function Trend({ line, points }: ReturnType<typeof pricePlot>) {
  const gradient = useId()
  if (points.length < 2) return null
  return <>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--focus)" stopOpacity=".28"/>
          <stop offset="100%" stopColor="var(--focus)" stopOpacity=".02"/>
        </linearGradient>
      </defs>
      <polygon points={'0,100 ' + line + ' 100,100'} fill={'url(#' + gradient + ')'}/>
      <polyline points={line} vectorEffect="non-scaling-stroke" fill="none" stroke="var(--green)" strokeWidth={2.5}/>
    </svg>
    {points.length <= 30 && points.map(({ x, y }, i) =>
      <i key={i} style={{ left: x + '%', top: y + '%' }}/>)}
  </>
}

function Plot({ days, at, choose }: Selection) {
  const plot = useMemo(() => pricePlot(days), [days])
  const marker = plot.points[at]
  function inspect(event: React.PointerEvent<HTMLDivElement>) {
    const { x, width } = event.currentTarget.getBoundingClientRect()
    choose(nearestDay(plot.points, (event.clientX - x) / width * 100))
  }
  return <div className="price-plot" role="img" aria-label={'Purchase price by invoice date, ' + days.length + ' dates'}>
    <div className="price-scale">{plot.ticks.map((n, i) => <span key={i}>{money(n)}</span>)}</div>
    <div className="price-line" onPointerDown={inspect} onPointerMove={inspect}>
      <Trend {...plot}/>
      <div style={{ left: marker.x + '%' }}><i style={{ top: marker.y + '%' }}/></div>
    </div>
    <div className="price-dates">
      <span>{businessDate(days[0].day)}</span>
      {days.length > 1 && <span>{businessDate(days[days.length - 1].day)}</span>}
    </div>
  </div>
}

export function PriceChart({ days, unit }: { days: DayRate[]; unit: string }) {
  const [day, setDay] = useState('')
  const index = days.findIndex(row => row.day === day)
  const selection = { days, at: index < 0 ? days.length - 1 : index, choose: (n: number) => setDay(days[n].day) }
  return <figure className="workspace-stack">
    <figcaption className="material-line">
      <h3>Daily price per {unit}</h3>
      {days.length > 1 && <Cursor {...selection}/>}
    </figcaption>
    <Plot {...selection}/>
    <p>{days.length > 1 ? 'Each point is a quantity-weighted average for that invoice date.' :
      'One invoice date so far. A second date will show how the price changed.'}</p>
  </figure>
}
