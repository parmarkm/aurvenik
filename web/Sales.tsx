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

function useSales() {
  const [data, setData] = useState<SalesSummary>()
  const [failed, setFailed] = useState(false)
  const [request, refresh] = useState(0)
  const [query, select] = useState<Extract<BrowsePrompt, { task: 'sales' }>>()
  usePromptRoute({ task: 'sales', submit: text => {
    const browse = browsePrompt(text)
    if (browse?.task !== 'sales') return
    select(browse)
    if (data || failed) {
      setData(undefined)
      setFailed(false)
      refresh(i => i + 1)
    }
  } })
  useEffect(() => {
    let active = true
    today().then(summary => {
      if (active) { setData(summary); setFailed(false) }
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [request])
  return {data, failed, query, reload: () => refresh(i => i + 1)}
}

function Report({ data, average }: { data: SalesSummary; average: boolean }) {
  const [products, setProducts] = useState(false)
  const tabs = <div className="sales-tabs" role="group" aria-label="Sales report">
    <button aria-pressed={!products} onClick={() => setProducts(false)}><ReceiptText size={17}/>Receipts</button>
    <button aria-pressed={products} onClick={() => setProducts(true)}><ChartBar size={17}/>Products</button>
  </div>
  return <>
    <div className="sales-stats">
      <div>Cash sales<strong data-testid="daily-total">{money(data.total)}</strong></div>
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

export function Sales() {
  const {data, failed, query, reload} = useSales()
  return <main className="sales-scroll">
    <section className="sales-page">
      <div className="flex items-center justify-between">
        <h1>Today’s sales</h1>
        <button className="secondary" onClick={reload}><RefreshCw size={16}/>Refresh</button>
      </div>
      {failed ? <p role="alert">Couldn't load sales. Check your connection, then refresh.</p> :
        data ? <><p>{data.day} · India Standard Time</p><Report data={data} average={query?.action === 'average'}/></> :
          <p role="status">Loading sales…</p>}
    </section>
  </main>
}
