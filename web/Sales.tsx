import { useSaleReturns } from './returns'
import { pickupIntent } from '../shared/preorders/requests'
import type { Authority } from '../shared/preorders'
import { Pickups } from './pickups/Panel'
import { PrivateView, usePermission } from './StaffGate'
import { refundPrompt } from '../shared/advanceRefunds'
import { RefundWorkspace, type RefundIntent } from './refunds/RefundWorkspace'
import { useStaff } from './StaffGate'
import { advancePrompt } from '../shared/advances'
import { AdvancePanel, type AdvanceIntent } from './advances/AdvancePanel'
import { useEffect, useState } from 'react'
import { ChartBar, ChevronRight, RefreshCw, ReceiptText } from 'lucide-react'
import { browsePrompt, type BrowsePrompt } from '../shared/browsePrompt'
import { usePromptRoute } from './PromptRoute'
import type { Sale, SalesSummary } from '../shared/contracts'
import { today } from './api'
import { money, receiptNumber, time } from './format'
import { Receipt } from './Payment'
import { productSales } from '../shared/productSales'
import { ProductSales } from './ProductSales'

type SalesQuery = Extract<BrowsePrompt, { task: 'sales' }>
const allRefunds = { action: 'list' } as const

function useSalesNavigation() {
  const [pickup, show] = useState<ReturnType<typeof pickupIntent>>()
  const [query, select] = useState<SalesQuery>()
  const [advance, openAdvance] = useState<AdvanceIntent>()
  const [refund, openRefund] = useState<RefundIntent>()
  const returns = useSaleReturns()
  usePromptRoute({ task: 'sales', submit: text => {
    if (returns.route(text)) {
      show(undefined)
      openRefund(undefined)
      return openAdvance(undefined)
    }
    const intent = pickupIntent(text)
    if (intent) { openRefund(undefined); openAdvance(undefined); return show(intent) }
    show(undefined)
    const refund = refundPrompt(text)
    if (refund) { openAdvance(undefined); return openRefund(refund) }
    const advance = advancePrompt(text)
    if (advance) { openRefund(undefined); return openAdvance(advance) }
    const browse = browsePrompt(text)
    if (browse?.task === 'sales') { openRefund(undefined); select(browse) }
  } })
  return { returns, query, advance, openAdvance, refund, openRefund, pickup }
}

function useSales(query?: SalesQuery) {
  const [data, setData] = useState<SalesSummary>()
  const [failed, setFailed] = useState(false)
  const [request, refresh] = useState(0)
  useEffect(() => {
    let active = true
    setData(undefined)
    setFailed(false)
    today().then(summary => {
      if (active) { setData(summary); setFailed(false) }
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [request, query])
  return { data, failed, reload: () => refresh(i => i + 1) }
}

function Report({ data, average }: { data: SalesSummary; average: boolean }) {
  const [products, setProducts] = useState(false)
  const tabs = <div className="sales-tabs" role="group" aria-label="Sales report">
    <button aria-pressed={!products} onClick={() => setProducts(false)}><ReceiptText size={17}/>Receipts</button>
    <button aria-pressed={products} onClick={() => setProducts(true)}><ChartBar size={17}/>Products</button>
  </div>
  return <>
    <div className="sales-stats">
      <div>Paid sales<strong data-testid="daily-total">{money(data.total)}</strong></div>
      <div>Orders<strong>{data.count}</strong></div>
      <div role={average ? 'status' : undefined}>Avg. order<strong>{money(data.count ? data.total / data.count : 0)}</strong></div>
    </div>
    {products ? <ProductSales products={productSales(data).products} tabs={tabs}/> :
      <>{tabs}<Transactions data={data}/></>}
  </>
}

function Transactions({ data }: { data: SalesSummary }) {
  const [sale, setSale] = useState<Sale>()
  const [filter, setFilter] = useState('')
  const rows = data.sales.filter(s => receiptNumber(s.number).includes(filter.trim()))
  return <>
    {!data.count && <p>Completed orders will appear here.</p>}
    {data.count > 0 && <label className="product-search receipt-search">
      <ReceiptText size={17}/>
      <input aria-label="Find receipt by number" placeholder="Find receipt by number"
        type="search" inputMode="numeric" value={filter} onChange={e => setFilter(e.target.value)}/>
    </label>}
    {data.count > 0 && !rows.length && <p role="status">No matching receipt today.</p>}
    {rows.map(s =>
      <button className="sale-row" key={s.number} onClick={() => setSale(s)}>
        <ReceiptText size={20}/><b>{receiptNumber(s.number)}</b><span>{time(s.createdAt)}</span>
        <span>{s.service}</span><b>{money(s.total)}</b><ChevronRight size={18}/>
      </button>)}
    {sale && <Receipt sale={sale} close={() => setSale(undefined)}/>}
  </>
}

type Navigation = ReturnType<typeof useSalesNavigation>
function SalesReport({ nav, controls }: { nav: Navigation; controls: React.ReactNode }) {
  const { data, failed, reload } = useSales(nav.query)
  return <main className="sales-scroll">
    <section className="sales-page">
      <div className="flex items-center justify-between">
        <h1>Today’s sales</h1>
        <button className="secondary" onClick={reload}><RefreshCw size={16}/>Refresh</button>
      </div>
      {controls}
      {failed ? <p role="alert">Couldn't load sales. Check your connection, then refresh.</p> :
        data ? <><p>{data.day} · India Standard Time</p><Report data={data} average={nav.query?.action === 'average'}/></> :
          <p role="status">Loading sales…</p>}
    </section>
  </main>
}

function SalesControls({ nav, grant }: { nav: Navigation; grant: Authority | null }) {
  const advance = !grant || grant.actions.includes('advance')
  const refunds = !grant || grant.actions.some(key => key === 'approve' || key === 'record')
  return <>
    {grant && <PrivateView/>}
    <div className="actions flex-wrap">
      {nav.returns.button}
      {advance && <button className="secondary" onClick={() => nav.openAdvance({ action: 'list' })}>Pre-order advances</button>}
      {refunds && <button className="secondary" onClick={() => nav.openRefund(allRefunds)}>Pre-order refunds</button>}
    </div>
    {advance && nav.advance && <AdvancePanel intent={nav.advance} close={() => nav.openAdvance(undefined)}/>}
    {grant && grant.actions.some(a => ['book', 'cancel', 'fulfil', 'pickup'].includes(a)) &&
      <Pickups grant={grant} intent={nav.pickup}/>}
  </>
}

export function Sales() {
  const nav = useSalesNavigation()
  const access = useStaff().preorders ?? null
  const report = usePermission('counter')
  const legacy = access === null && !report
  const grant = access && access !== 'failed' ? access : undefined
  const key = grant && [grant.outletId, grant.revision, grant.directoryRevision].join('/')
  if (nav.returns.panel) return nav.returns.panel
  if (legacy || (nav.refund && (access === null || grant?.actions.some(a => a === 'approve' || a === 'record')))) {
    return <RefundWorkspace key={key} grant={grant} intent={nav.refund ?? allRefunds}
      all={() => nav.openRefund(allRefunds)} back={legacy ? undefined : () => nav.openRefund(undefined)}/>
  }
  const controls = access === 'failed' ? <>{nav.returns.button}
    <p role="alert">Pre-order access unavailable. Open Workspaces to retry.</p></>
    : <SalesControls key={key} nav={nav} grant={access}/>
  if (report) return <SalesReport nav={nav} controls={controls}/>
  return <main className="sales-scroll"><section className="sales-page"><h1>Pre-orders</h1>
    {grant && !grant.actions.length ? <p>No assigned duties.</p> : controls}
  </section></main>
}
