import { AlertTriangle } from 'lucide-react'
import type { ClosingRecord, ClosingSale, ClosingView } from '../../shared/closing'
import { businessDate, money, receiptNumber, time } from '../format'
import { Collections } from './Collections'
import { CloseCounts } from './CloseCounts'

function when(at: string) {
  return businessDate(at) + ' · ' + time(at) + ' IST'
}

export function LateSales({ sales }: { sales?: ClosingSale[] }) {
  if (!sales?.length) return null
  return <div className="close-receipts">
    <h3>Late receipts</h3>
    <ul>{sales.map(sale => <li key={sale.number}>
      <span>{receiptNumber(sale.number)} · {when(sale.createdAt)}</span>
      <strong>{money(sale.total)}</strong>
    </li>)}</ul>
  </div>
}

export function RecountNotice({ data }: { data: ClosingView }) {
  const { record, recount, lateSales } = data
  if (!record || !recount) return null
  const previous = record.preview
  return <section className="workspace-card workspace-stack close-recount" aria-labelledby="recount-title">
    <div className="workspace-error" role="alert">
      <h2 id="recount-title"><AlertTriangle size={19} aria-hidden="true"/>Recount required</h2>
      <p>Sales, advances or refunds changed after {record.signature ? 'sign-off' : 'submission'}. Review collections, recount cash and stock, then submit for sign-off.</p>
    </div>
    <div className="close-comparison">
      <div><span>Previously expected cash</span><strong>{money(previous.cash)}</strong></div>
      <div><span>Now expected cash</span><strong>{money(recount.cash)}</strong></div>
      <div><span>Cash change</span><strong>{money(recount.cash - previous.cash)}</strong></div>
    </div>
    {(recount.creditOrders ?? 0) > (previous.creditOrders ?? 0) &&
      <p>Sales on account changed the stock count. They are excluded from cash.</p>}
    <LateSales sales={lateSales}/>
  </section>
}

function PreviousRecord({ record }: { record: ClosingRecord }) {
  const { input, preview, signature } = record
  return <article className="workspace-stack">
    <h3>Submitted by {record.submittedBy} · {when(record.submittedAt)}</h3>
    <Collections preview={preview}/>
    <p>Counted cash {money(input.cash)}</p>
    <p>{signature ? 'Signed by ' + signature.by + ' · ' + when(signature.at) : 'Unsigned'}</p>
    <LateSales sales={record.lateSales}/>
    <CloseCounts stock={preview.stock} counts={input.counts}/>
  </article>
}

export function EarlierSubmissions({ data }: { data: ClosingView }) {
  const records = [...(data.history ?? [])]
  if (data.recount && data.record) records.push(data.record)
  if (!records.length) return null
  return <details className="workspace-card close-history">
    <summary className="workspace-disclosure">Earlier submissions ({records.length})</summary>
    {records.reverse().map(record => <PreviousRecord key={record.input.id} record={record}/>)}
  </details>
}
