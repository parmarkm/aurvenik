import { PackageOpen, Search } from 'lucide-react'
import type { DashboardBatch, DashboardData, DashboardQuery } from '../../shared/dashboard'
import { planCode } from '../../shared/planCode'
import { shortageLabels } from '../batches/shortageLabels'
import { businessDate, time } from '../format'
import { Photo } from '../Photo'
import { filters, inFilter, searchBatches } from './view'

type Controls = { query: DashboardQuery; apply: (query: DashboardQuery) => void }
type Row = { batch: DashboardBatch; data: DashboardData }

function Stage({ batch, data }: Row) {
  if (batch.produced || batch.purchase) {
    const alert = inFilter(batch, 'expiry', data.today)
    const label = batch.expired ? 'Expired' : alert ? 'Expires today' : 'Expiry'
    return <span className={alert ? 'dashboard-alert' : undefined}>
      {label} · {businessDate(batch.expiry)}{alert && batch.expired && ' · Sale blocked'}
    </span>
  }
  const ready = batch.readyAt
  if (!ready) return <span>Planned · {batch.planned} {batch.planned === 1 ? 'unit' : 'units'}</span>
  const late = Date.parse(ready) < Date.parse(data.asOf)
  return <span className={late ? 'dashboard-alert' : undefined}>
    {batch.stage ?? 'In progress'} · {batch.planned} planned · {late ? 'Overdue' : 'Expected'} {businessDate(ready)}, {time(ready)} IST
  </span>
}

function Quantities({ batch }: { batch: DashboardBatch }) {
  return <dl className="dashboard-quantities" data-purchased={!!batch.purchase}>
    {batch.purchase ? <div><dt>Received</dt><dd>{batch.purchase.received}<small>from supplier</small></dd></div> : <>
      <div><dt>Produced</dt><dd>{batch.produced}<small>{batch.planned} planned</small></dd></div>
      <div><dt>Bakery{batch.shortages?.bakery.pending ? ' expected' : ''}</dt><dd>{batch.bakery}<small>{batch.availableBakery} available</small></dd></div>
      <div><dt>In transit</dt><dd>{batch.transit}</dd></div>
    </>}
    <div><dt>Outlet{batch.shortages?.outlet.pending ? ' expected' : ''}</dt><dd>{batch.outlet}<small>{batch.availableOutlet} sellable</small></dd></div>
    <div><dt>Sold</dt><dd>{batch.sold}</dd></div>
    <div><dt>Waste</dt><dd>{batch.waste}<small>approved</small></dd></div>
  </dl>
}

function Batch({ batch, data }: Row) {
  const code = planCode(batch.number)
  const shortages = shortageLabels(batch.shortages)
  return <article className="dashboard-batch" aria-label={batch.name + ' · ' + code}>
    <div className="dashboard-item">
      <Photo id={batch.productId} name={batch.name}/>
      <div>
        <h3>{batch.name}</h3>
        <p className="wrap-anywhere"><span>{code}</span>
          {batch.purchase ? ' · Supplier lot ' + batch.purchase.lot : batch.produced > 0 && ' · Completed'}
        </p>
        <p><Stage batch={batch} data={data}/></p>
      </div>
    </div>
    {(batch.produced > 0 || batch.purchase) && <Quantities batch={batch}/>}
    {batch.reserved + batch.requested + batch.pendingWaste + shortages.length > 0 && <div className="dashboard-flags">
      {batch.reserved > 0 && <span>{batch.reserved} reserved</span>}
      {batch.requested > 0 && <span>{batch.requested} requested</span>}
      {batch.pendingWaste > 0 && <span className="dashboard-alert">{batch.pendingWaste} waste pending approval</span>}
      {shortages.map(label => <span key={label} className="dashboard-alert">{label}</span>)}
    </div>}
  </article>
}

function SearchBox({ query, apply }: Controls) {
  return <label className="search-box"><Search size={17}/>
    <input aria-label="Search by product, batch code or supplier lot" type="search" placeholder="Product, batch or lot"
      value={query.search ?? ''} onChange={event => apply({ ...query, search: event.target.value })}/>
  </label>
}

type List = { batches: DashboardBatch[]; today: string }

function Filters({ batches, today, query, apply }: List & Controls) {
  return <div className="categories" role="group" aria-label="Filter batches">
    {filters.map(({ key, label }) => {
      const count = batches.filter(row => inFilter(row, key, today)).length
      return <button key={key} aria-label={label} aria-pressed={query.filter === key}
        onClick={() => apply({ ...query, filter: key })}>
        {label} <span>{count}</span>
      </button>
    })}
  </div>
}

export function BatchStock({ data, query, apply }: Controls & { data: DashboardData }) {
  const searched = searchBatches(data.batches, query.search)
  const visible = searched.filter(batch => inFilter(batch, query.filter, data.today))
  const hint = filters.find(item => item.key === query.filter)?.hint
  return <section className="workspace-card dashboard-stock">
    <header>
      <div><h2>Batch stock</h2><p>Active batches and this trading day’s activity. Sold and waste totals cover each batch’s lifetime.</p></div>
      <SearchBox query={query} apply={apply}/>
    </header>
    <Filters query={query} apply={apply} batches={searched} today={data.today}/>
    {(query.filter !== 'all' || query.search) && <div className="dashboard-result">
      <p role="status">{visible.length} {visible.length === 1 ? 'batch' : 'batches'} · {hint ?? 'All stages'}</p>
      <button onClick={() => apply({ filter: 'all' })}>Clear filters</button>
    </div>}
    {visible.map(batch => <Batch key={batch.number} batch={batch} data={data}/>)}
    {!visible.length && <div className="dashboard-empty">
      <PackageOpen size={32}/>
      <h3>{data.batches.length ? 'No matching batches' : 'No active batches'}</h3>
      <p>{data.batches.length ? 'Change the search or filter to see other batches.'
        : 'Start a batch or receive a supplier lot to show stock here.'}</p>
    </div>}
  </section>
}
