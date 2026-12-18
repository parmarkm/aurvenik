import { useMemo, useState } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'
import type { PriceRequest } from '../../../shared/materialPrices'
import { materialKey } from '../../../shared/materials'
import type { MaterialBook } from '../api'
import { businessDate } from '../../format'
import { PriceChart } from './PriceChart'
import { PriceTable, type ShowInvoice } from './PriceTable'
import { priceReport, priceRows, priceText, startPrices, supplierNames, type PriceFilter, type PriceReport } from './priceData'
import './prices.css'

type Props = { book: MaterialBook; request?: PriceRequest; onInvoice?: ShowInvoice }
type Filter = { filter: PriceFilter; update: (filter: PriceFilter) => void }

function MaterialSelect({ book: { items, bills }, filter, update }: Props & Filter) {
  const purchased = new Set(bills.flatMap(bill => bill.lines.map(line => line.code)))
  const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name))
  return <label className="workspace-label">Material
    <select className="workspace-control" value={filter.code} onChange={e => update({ ...filter, code: e.target.value })}>
      <option value="" disabled>Choose a material</option>
      {[true, false].map(hasPrice => <optgroup key={String(hasPrice)} label={hasPrice ? 'Purchased' : 'No purchase bills'}>
        {sorted.filter(item => purchased.has(item.code) === hasPrice).map(item =>
          <option key={item.code} value={item.code}>{item.name} · {item.code}</option>)}
      </optgroup>)}
    </select>
  </label>
}

function Filters({ book, filter, update }: Props & Filter) {
  const suppliers = supplierNames(book.bills)
  const unknown = filter.supplier && !suppliers.some(name => materialKey(name) === filter.supplier)
  return <div className="price-filters">
    <MaterialSelect {...{ book, filter, update }}/>
    <label className="workspace-label">Supplier
      <select className="workspace-control" value={filter.supplier} onChange={e => update({ ...filter, supplier: e.target.value })}>
        <option value="">All suppliers</option>
        {unknown && <option value={filter.supplier}>{filter.supplier} (no bills)</option>}
        {suppliers.map(name => <option key={name} value={materialKey(name)}>{name}</option>)}
      </select>
    </label>
    <label className="workspace-label">From
      <input className="workspace-control" type="date" value={filter.from}
        onChange={e => update({ ...filter, from: e.target.value })}/>
    </label>
    <label className="workspace-label">To
      <input className="workspace-control" type="date" value={filter.to}
        onChange={e => update({ ...filter, to: e.target.value })}/>
    </label>
  </div>
}

function Summary({ days, average, change, unit }: PriceReport) {
  const latest = days[days.length - 1]
  const delta = change.toLocaleString('en-IN', { maximumFractionDigits: 2, signDisplay: 'exceptZero' })
  return <dl className="price-summary">
    <div><dt>Latest / {unit}</dt><dd>{priceText(latest.rate)}</dd><small>{businessDate(latest.day)}</small></div>
    <div><dt>Change</dt><dd data-alert={change > 0}>{days.length > 1 ? delta + '%' : '—'}</dd>
      <small>{days.length > 1 ? 'Since ' + businessDate(days[0].day) : 'Needs two dates'}</small></div>
    <div><dt>Average / {unit}</dt><dd>{priceText(average)}</dd><small>By quantity</small></div>
  </dl>
}

function Results({ book, request, filter, onInvoice }: Props & { filter: PriceFilter }) {
  const item = book.items.find(item => item.code === filter.code)
  const rows = useMemo(() => priceRows(book.bills, filter), [book.bills, filter])
  const report = useMemo(() => item && priceReport(rows, item.kind), [item, rows])
  if (filter.from && filter.to && filter.to < filter.from) return <p role="alert" className="workspace-error">
    Choose an end date on or after the start date.</p>
  if (!item && request?.item) return <p className="workspace-error" role="alert">
    Could not identify “{request.item}”. Choose the exact material above.</p>
  if (!report || !item) return <div className="price-empty workspace-card" role="status">
    <ChartNoAxesCombined size={28}/>
    <h3>{book.bills.length ? 'No matching purchases' : 'No purchase bills yet'}</h3>
    <p>{book.bills.length ? 'Try another material, supplier or date range.' :
      'Receive a purchase bill to start tracking prices. Stock counts do not include a price.'}</p>
  </div>
  return <>
    <div className="workspace-card workspace-stack">
      <Summary {...report}/>
      <PriceChart days={report.days} unit={report.unit}/>
    </div>
    <PriceTable rows={rows} kind={item.kind} onInvoice={onInvoice}/>
  </>
}

export function PriceHistory({ book, request, onInvoice }: Props) {
  const [filter, update] = useState(() => startPrices(book.items, book.bills, request))
  const clear = () => update({ code: filter.code, supplier: '', from: '', to: '' })
  const active = filter.supplier || filter.from || filter.to
  return <section className="price-history workspace-stack" aria-label="Material price movement">
    <header className="material-line">
      <div><h2>Material price movement</h2><p>Accepted invoice prices before tax, returns and credits.</p></div>
      {active && <button className="stock-link" onClick={clear}>Clear filters</button>}
    </header>
    <Filters {...{ book, filter, update }}/>
    <Results key={JSON.stringify(filter)} {...{ book, request, filter, onInvoice }}/>
  </section>
}
