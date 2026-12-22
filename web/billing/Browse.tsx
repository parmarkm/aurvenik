import { ArrowLeft, Plus, RefreshCw } from 'lucide-react'
import type { BillRow } from '../../shared/billing'
import { inr } from '../rupee'
import { Register } from './Register'
import type { Scope } from './navigation'
import { TermSummary } from './Settings'

type Props = Scope & { back: () => void; reload: () => void }
function Navigation({ intent, open, back, reload }: Props) {
  return <nav className="books-tabs" aria-label="Billing views">
    <button onClick={back}><ArrowLeft size={16}/>Books</button>
    <button aria-pressed={intent.action === 'overview'} onClick={() => open({ action: 'overview' })}>Sales register</button>
    <button aria-pressed={intent.action === 'preorders'} onClick={() => open({ action: 'preorders' })}>Pre-orders</button>
    <button aria-pressed={intent.action === 'receivables'} onClick={() => open({ action: 'receivables' })}>Receivables</button>
    <button aria-label="Refresh billing" onClick={reload}><RefreshCw size={16}/></button>
  </nav>
}

const sum = (rows: BillRow[], field: 'outstanding' | 'refund') => rows.reduce((n, row) => n + BigInt(row[field] ?? 0), 0n)

function Totals({ view }: Pick<Props, 'view'>) {
  const { rows, today } = view
  const overdue = rows.filter(row => row.due && row.due < today)
  return <dl className="billing-totals workspace-card">
    <div><dt>Receivables</dt><dd>{inr(sum(rows, 'outstanding'))}</dd></div>
    <div><dt>Overdue</dt><dd>{inr(sum(overdue, 'outstanding'))}</dd></div>
    <div><dt>Refunds owed</dt><dd>{inr(sum(rows, 'refund'))}</dd></div>
    <div><dt>Open pre-orders</dt><dd>{rows.filter(row => row.open).length}</dd></div>
  </dl>
}

function Actions({ view, open }: Scope) {
  if (!view.policy) return <section className="workspace-card workspace-stack">
    <h2>Start with sales accounts</h2>
    <p>Review account codes, advance timing and credit terms. You also need an open period and reviewed GST rules.</p>
    <button className="primary" onClick={() => open({ action: 'setup' })}>Set up billing</button>
  </section>
  return <section className="workspace-stack workspace-card">
    <div className="books-row">
      <TermSummary terms={view.policy.terms}/>
      <div className="billing-buttons">
        <button className="workspace-disclosure" onClick={() => open({ action: 'setup' })}>Billing terms</button>
        <button className="workspace-disclosure" onClick={() => open({ action: 'setup', pos: 'status' })}>POS billing</button>
      </div>
    </div>
    <div className="billing-buttons">
      <button className="primary" onClick={() => open({ action: 'issue' })}><Plus size={17}/>New sale</button>
      <button className="secondary" onClick={() => open({ action: 'receipt' })}>Bill a receipt</button>
      <button className="secondary" onClick={() => open({ action: 'preorder' })}>New pre-order</button>
    </div>
  </section>
}

export function Browse(props: Props) {
  return <>
    <Navigation {...props}/>
    <Totals {...props}/>
    {(!props.view.policy || props.intent.action === 'overview') && <Actions {...props}/>}
    {props.view.policy && <Register {...props}/>}
  </>
}
