import { useEffect, useState } from 'react'
import { ChevronRight, RefreshCw, ReceiptText } from 'lucide-react'
import type { Sale, SalesSummary } from '../shared/contracts'
import { today } from './api'
import { money, receiptNumber, time } from './format'
import { Receipt } from './Payment'

function useSales() {
  const [data, setData] = useState<SalesSummary>()
  const [failed, setFailed] = useState(false)
  const [request, refresh] = useState(0)
  useEffect(() => {
    let active = true
    today().then(summary => {
      if (active) { setData(summary); setFailed(false) }
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [request])
  return {data, failed, reload: () => refresh(i => i + 1)}
}

function Transactions({ data }: { data: SalesSummary }) {
  const [sale, setSale] = useState<Sale>()
  return <>
    <div className="sales-stats">
      <div>Cash sales<strong data-testid="daily-total">{money(data.total)}</strong></div>
      <div>Orders<strong>{data.count}</strong></div>
      <div>Avg. order<strong>{money(data.count ? data.total / data.count : 0)}</strong></div>
    </div>
    <h2>Receipts</h2>
    {!data.count && <p>Completed orders will appear here.</p>}
    {data.sales.map(s =>
      <button className="sale-row" key={s.number} onClick={() => setSale(s)}>
        <ReceiptText size={20}/><b>{receiptNumber(s.number)}</b><span>{time(s.createdAt)}</span>
        <span>{s.service}</span><b>{money(s.total)}</b><ChevronRight size={18}/>
      </button>)}
    {sale && <Receipt sale={sale} close={() => setSale(undefined)}/>}
  </>
}

export function Sales() {
  const {data, failed, reload} = useSales()
  return <main className="sales-scroll">
    <section className="sales-page">
      <div className="flex items-center justify-between">
        <h1>Today’s sales</h1>
        <button className="secondary" onClick={reload}><RefreshCw size={16}/>Refresh</button>
      </div>
      {failed ? <p role="alert">Couldn't load sales. Check your connection, then refresh.</p> :
        data ? <><p>{data.day} · India Standard Time</p><Transactions data={data}/></> :
          <p role="status">Loading sales…</p>}
    </section>
  </main>
}
