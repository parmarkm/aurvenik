import { useState } from 'react'
import type { BillDocument, BillRow } from '../../shared/billing'
import { BillingPrint } from '../billingPrint'
import { request } from '../request'
import { inr } from '../rupee'
import { endpoint, labels, source, stamp, type Scope } from './navigation'

type Row = Pick<Scope, 'open'> & { row: BillRow }
function Actions({ row: { revision, kind, settlement, open: active }, open }: Row) {
  if (active) return <>
    <button className="secondary" onClick={() => open({ action: 'fulfil', revision })}>Fulfil order</button>
    <button className="secondary" onClick={() => open({ action: 'cancel', revision })}>Cancel pre-order</button>
  </>
  if (kind !== 'issue' && kind !== 'fulfil') return null
  return <>
    <button className="secondary" onClick={() => open({ action: 'credit', revision })}>Add credit note</button>
    {settlement === 'credit' &&
      <button className="secondary" onClick={() => open({ action: 'debit', revision })}>Add debit note</button>}
  </>
}

function Metadata({ row, view }: Pick<Scope, 'view'> & { row: BillRow }) {
  const parent = row.original && view.rows.find(item => item.id === row.original)
  return <div>
    <strong>{source(row)}</strong>
    <p>{labels[row.kind]}{parent && ' · For ' + source(parent)} {row.channel && ' · ' + row.channel}
      {row.settlement && ' · ' + row.settlement}</p>
    {row.readyAt && <p>{row.open ? 'Open' : 'Closed'} · {stamp(row.readyAt)}</p>}
    <p>{stamp(row.at)} · {row.actor}</p>
    <p>{row.receipt && 'POS #' + row.receipt} {row.journal && ' · Journal #' + row.journal}</p>
  </div>
}

function Amount({ row }: { row: BillRow }) {
  return <div className="billing-due">
    {row.amount !== undefined && <strong>{inr(row.amount)}</strong>}
    {row.outstanding !== undefined && <p>Outstanding {inr(row.outstanding)}</p>}
    {!!row.refund && <p>Refund owed {inr(row.refund)}</p>}
    {row.due && !!row.outstanding && <p>Due {row.due}</p>}
  </div>
}

function useDocument() {
  const [document, show] = useState<BillDocument>()
  const [busy, wait] = useState('')
  const [error, warn] = useState('')
  async function read(id: string) {
    wait(id)
    warn('')
    try { show(await request<BillDocument>(endpoint + '/document', { id })) }
    catch { warn('Could not open this document. Refresh billing and check access.') }
    finally { wait('') }
  }
  return { busy, error, document, read, close: () => show(undefined) }
}

function selection({ intent, view }: Scope) {
  const rows = [...view.rows].sort((a, b) => b.revision - a.revision)
  if (intent.action === 'preorders') return { title: 'Open pre-orders', rows: rows.filter(row => row.open) }
  if (intent.action === 'receivables') return { title: 'Receivables', rows: rows.filter(row => !!row.outstanding || !!row.refund) }
  if (intent.action === 'reprint') return { title: 'View and reprint', rows: rows.filter(row => row.number &&
    (intent.revision === undefined || intent.revision === row.revision)) }
  return { title: 'Sales register', rows }
}

export function Register(props: Scope) {
  const { title, rows } = selection(props)
  const { error, document, busy, read, close } = useDocument()
  return <section className="workspace-card workspace-stack">
    <h2>{title}</h2>
    {props.intent.action === 'receivables' && <p>Outstanding balances include adjustments. Refunds are separate liabilities.</p>}
    {!rows.length && <p>No matching entries.</p>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <ul className="books-list">{rows.map(row => <li key={row.id}>
      <Metadata row={row} view={props.view}/>
      <Amount row={row}/>
      <div className="billing-buttons">
        {row.number && <button className="secondary" disabled={!!busy} onClick={() => read(row.id)}>
          {busy === row.id ? 'Loading…' : 'View document B' + row.revision}
        </button>}
        {!busy && <Actions row={row} open={props.open}/>}
      </div>
    </li>)}</ul>
    {document && <BillingPrint document={document} close={close}/>}
  </section>
}
