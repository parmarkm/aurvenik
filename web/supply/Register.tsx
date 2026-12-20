import { useState } from 'react'
import type { SupplyEntry, SupplyLot } from '../../shared/supply'
import type { SupplyIntent } from '../../shared/supplyPrompt'
import { businessDate, time } from '../format'
import { DownloadEvidence } from './Evidence'
import { Facts } from './Facts'
import { Figures } from './Figures'
import { matches, type View } from './model'

type Props = { view: View; intent: SupplyIntent; clear: () => void }

function Lot({ view, lot }: { view: View; lot: SupplyLot }) {
  const { code, receiptId, expired, available, unbilled, remaining } = lot
  const receipt = view.delivery(receiptId)
  if (!receipt) return null
  const quantity = (value: number) => view.quantity(code, value)
  return <article className="workspace-stack supply-entry">
    <div className="material-line">
      <h3>{view.items.get(code)?.name} · {code}</h3>
      <span className="material-available" data-short={expired || !available}>
        {expired ? 'Expired' : available ? 'Available ' + quantity(available) : 'Unavailable'}
      </span>
    </div>
    <p>{receipt.supplier} · {receipt.reference} · Lot {receipt.lot}
      {receipt.expiry && ' · Expires ' + businessDate(receipt.expiry)}</p>
    <Figures values={{
      Accepted: quantity(receipt.accepted), 'On hand': quantity(remaining), Available: quantity(available),
      Billed: quantity(receipt.accepted - unbilled), Unbilled: quantity(unbilled),
    }}/>
  </article>
}

function reference(view: View, { change }: SupplyEntry) {
  if (change.action === 'spec') return change.code + ' · ' + businessDate(change.effective)
  if (change.action === 'delivery') return [change.reference, change.code, change.lot].join(' · ')
  if (change.action === 'invoice') return change.supplier + ' · ' + change.invoiceNumber
  if (change.action === 'issue') return change.trial
  const issue = view.records.get(change.issueId)?.change
  return issue?.action === 'issue' ? issue.trial : 'Trial'
}

const history = { spec: 'Purchase defaults', delivery: 'Delivery', invoice: 'Invoice', issue: 'Trial issue', reconcile: 'Trial close' }

function Record({ view, row }: { view: View; row: SupplyEntry }) {
  return <article className="workspace-stack supply-entry">
    <details>
      <summary className="workspace-disclosure">
        {history[row.change.action]} · {reference(view, row)}
      </summary>
      <Facts view={view} change={row.change} entry={row}/>
    </details>
    <small>{row.actor} · {businessDate(row.at)} · {time(row.at)} IST</small>
    {row.evidence && <DownloadEvidence id={row.operationId} name={row.evidence.name}/>}
  </article>
}

function Lots({ view, code }: { view: View; code?: string }) {
  const [limit, more] = useState(12)
  const rows = view.lots.filter(row => !code || row.code === code).reverse()
  return <>
    <div><h2>Delivery lots</h2><p>These figures exclude shared stock and deliveries at other sites.</p></div>
    {!rows.length && <p>No matching lots at this site. Receive a delivery to track accepted and unbilled quantities.</p>}
    {rows.slice(0, limit).map(row => <Lot key={row.receiptId} view={view} lot={row}/>)}
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 12)}>Show more lots</button>}
  </>
}

export function Register({ view, intent, clear }: Props) {
  const [limit, more] = useState(12)
  const [filter, setFilter] = useState('')
  const query = filter.trim().toUpperCase()
  const code = intent.code || query
  const result = view.entries.filter(row => matches(view, row, { ...intent, code })).reverse()
  const file = intent.action === 'file'
  return <>
    {file || !!intent.code ? <div className="material-line">
      <strong>{intent.reference ?? intent.invoiceNumber ?? intent.code ?? 'All attachments'}</strong>
      <button className="secondary" onClick={clear}>Show all site stock</button>
    </div> : <label className="workspace-label">Filter by material code
      <input className="workspace-control" placeholder="Enter exact code" value={filter} onChange={e => setFilter(e.target.value)}/>
    </label>}
    {!file && <Lots view={view} code={code}/>}
    <h2>{file ? 'Private evidence' : 'Site history'}</h2>
    {!result.length && <p>{file ? 'No matching evidence at this site.' : 'No matching entries at this site.'}</p>}
    {result.slice(0, limit).map(row => <Record key={row.operationId} view={view} row={row}/>)}
    {result.length > limit && <button className="secondary" onClick={() => more(limit + 12)}>Show more entries</button>}
  </>
}
