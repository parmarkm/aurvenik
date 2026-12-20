import { useState } from 'react'
import { intelligencePrompt } from '../../shared/intelligence/prompt'
import { Brief } from '../intelligence/Brief'
import { useIntelligence } from '../intelligence/useIntelligence'
import { ArrowUpRight, Package, RefreshCw, Sparkles } from 'lucide-react'
import { dashboardPrompt, type DashboardData, type DashboardQuery } from '../../shared/dashboard'
import { businessDate, money, time } from '../format'
import { staffPage, type Page } from '../Header'
import { Prompt } from '../Prompt'
import { useComposer, type Request } from '../PromptRoute'
import { usePermission, useStaff } from '../StaffGate'
import { batchWorkspace } from '../batches/workspace'
import { BatchStock } from './BatchStock'
import { useDashboard } from './useDashboard'
import { stockTotals } from './view'
import './dashboard.css'

type Navigation = { go: (page: Page, request?: Request) => void }
type Feed = ReturnType<typeof useDashboard>

function Updated({ data, live, stale }: Feed) {
  if (!data) return stale ? null : <p role="status">Loading dashboard…</p>
  const state = stale ? 'Last update' : live ? 'Live' : 'Auto-refresh'
  return <p><span className="dashboard-feed" data-live={live && !stale}>{state}</span>
    {' · '}{businessDate(data.asOf)} · {time(data.asOf)} IST</p>
}

type HeadingProps = Navigation & { feed: Feed; visible: boolean; toggle: () => void }

function Heading({ feed, visible, toggle, go }: HeadingProps) {
  const session = useStaff()
  const role = session.user?.role
  const batches = batchWorkspace(role, session.scope)
  return <header className="dashboard-heading">
    <div><h1>Dashboard</h1><Updated {...feed}/></div>
    <button className="secondary" aria-label="Refresh dashboard" onClick={feed.refresh} disabled={feed.loading}>
      <RefreshCw size={17} className={feed.loading ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" aria-expanded={visible} onClick={toggle}>
      <Sparkles size={17}/>Dashboard prompt
    </button>
    {staffPage(role, 'Batches') && <button className="primary" onClick={() => go('Batches')}>
      <Package size={18}/>{batches.outlet ? batches.title : 'Open batches'}
    </button>}
  </header>
}

function DashboardPrompt({ apply, review }: { apply: (query: DashboardQuery) => void; review?: () => void }) {
  const [text, change] = useState('')
  const [invalid, warn] = useState(false)
  function submit(value: string) {
    if (review && intelligencePrompt(value)) {
      warn(false)
      review()
      return
    }
    const query = dashboardPrompt(value)
    warn(!query)
    if (query) apply(query)
  }
  return <div className="order-ai">
    <Prompt task="dashboard" label="Dashboard instructions" placeholder="Show stock in transit"
      busy={false} value={text} change={value => { change(value); warn(false) }} submit={submit} action="Show results"/>
    {invalid ? <p role="alert">Filters unchanged. Try “Show production” or “Show dashboard for bread”.</p>
      : <p>Try “Show expiry alerts” or “Show requests for bread”. Prompts filter batches locally.</p>}
  </div>
}

function MaterialAlerts({ data, go }: Navigation & { data: DashboardData }) {
  const role = useStaff().user?.role
  const alerts = data.materials
  if (!staffPage(role, 'Inventory management') || !alerts || !(alerts.pending || alerts.shortages || alerts.alerts)) return null
  return <div className="workspace-card dashboard-result">
    <p><strong>Materials</strong> · {alerts.shortages} below zero · {alerts.pending} awaiting review</p>
    {alerts.alerts ? <button onClick={() => go('Inventory management', { task: 'inventory', text: 'Show stock alerts' })}>
      Stock alerts ({alerts.alerts}) <ArrowUpRight size={15}/>
    </button> : <button onClick={() => go('Inventory management')}>Review materials <ArrowUpRight size={15}/></button>}
  </div>
}

function ShortageAlert({ data, go }: Navigation & { data: DashboardData }) {
  const session = useStaff()
  const role = session.user?.role
  if (!staffPage(role, 'Night close', session)) return null
  const locations = role === 'executive-chef' ? session.scope?.review : undefined
  const pending = data.batches.reduce((total, { shortages }) => {
    if (!shortages) return total
    if (!locations) return total + shortages.bakery.pending + shortages.outlet.pending
    return locations.reduce((count, position) => count + shortages[position].pending, total)
  }, 0)
  if (!pending) return null
  const title = locations ? 'Review stock shortages' : 'Open night close'
  return <div className="workspace-card dashboard-result">
    <p><strong>Stock shortages</strong> · {pending} {pending === 1 ? 'unit' : 'units'} awaiting review</p>
    <button onClick={() => go('Night close')}>{title} <ArrowUpRight size={15}/></button>
  </div>
}

function Overview({ data, go }: Navigation & { data: DashboardData }) {
  const role = useStaff().user?.role
  const stock = stockTotals(data.batches)
  const sales = staffPage(role, 'Sales') && data.sales
  return <div className="dashboard-overview">
    <section className="workspace-card">
      <h2>Current stock</h2>
      <dl className="dashboard-totals">
        <div><dt>Bakery available</dt><dd>{stock.bakery}</dd></div>
        <div><dt>In transit</dt><dd>{stock.transit}</dd></div>
        <div><dt>Outlet sellable</dt><dd>{stock.outlet}</dd></div>
        <div><dt>Reserved</dt><dd>{stock.reserved}</dd></div>
      </dl>
    </section>
    {sales && <section className="workspace-card dashboard-sales">
      <div><h2>Trading day sales</h2>
        <button onClick={() => go('Sales')}>View sales <ArrowUpRight size={15}/></button>
      </div>
      <p>{businessDate(data.day)} · Cutoff {data.cutoff} IST</p>
      <div><strong>{money(sales.total)}</strong>
        <p>{sales.count} {sales.count === 1 ? 'order' : 'orders'} · {sales.units} {sales.units === 1 ? 'unit' : 'units'}</p>
      </div>
    </section>}
  </div>
}

function Intelligence({ go, open, toggle }: Navigation & { open: boolean; toggle: () => void }) {
  const feed = useIntelligence()
  return <Brief go={go} open={open} toggle={toggle} feed={feed}/>
}

export function Dashboard({ go }: Navigation) {
  const produce = usePermission('production')
  const [brief, expand] = useState(false)
  const feed = useDashboard()
  const [visible, show] = useComposer('dashboard')
  const [query, apply] = useState<DashboardQuery>({ filter: 'all' })
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack dashboard">
    <Heading go={go} feed={feed} visible={visible} toggle={() => show(!visible)}/>
    {visible && <DashboardPrompt apply={apply} review={produce ? () => expand(true) : undefined}/>}
    {produce && <Intelligence go={go} open={brief} toggle={() => expand(!brief)}/>}
    {feed.stale && <p className="workspace-error" role="alert">
      {feed.data ? 'Updates paused. Figures may be out of date.' : 'Could not load the dashboard.'}
      {' '}Check the connection and refresh.
    </p>}
    {feed.data && <>
      <Overview data={feed.data} go={go}/>
      <ShortageAlert data={feed.data} go={go}/>
      <MaterialAlerts data={feed.data} go={go}/>
      <BatchStock data={feed.data} query={query} apply={apply}/>
    </>}
  </div></main>
}
