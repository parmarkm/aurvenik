import type { PayableRow } from '../../shared/payables'
import { inr } from '../rupee'
import { Facts } from './fields'
import { BillLines } from './Invoice'
import { actions, type Action, type Scope } from './navigation'
import { sum, type Report } from './report'

type Props = Scope & { report: Report }
type Invoice = Scope & { row: PayableRow }

export function Totals({ report }: { report: Report }) {
  const { posted, advances, tax, deliveries } = report
  return <section className="workspace-card ap-totals">
    <Facts items={{
      'Outstanding due': inr(sum(posted, r => r.due)), 'Overdue': inr(sum(posted.filter(r => r.overdue), r => r.due)),
      'Pending input tax': inr(sum(tax, r => r.credit.pending)), 'Advance left': inr(sum(advances, r => r.remaining)),
      'Supplier credit': inr(sum(posted, r => r.credit)), 'Unbilled liability': inr(sum(deliveries, r => r.outstanding)),
    }}/>
  </section>
}

function SettlementHistory({ book, row }: Invoice) {
  const settlements = book.settlements.filter(r => r.billId === row.bill.operationId)
  return <details>
    <summary className="workspace-disclosure">Source lines and settlements · {settlements.length}</summary>
    <BillLines book={book} bill={row.bill}/>
    {settlements.map(s => <p key={s.operationId}>
      {s.date} · {s.reference} · {s.action === 'credit' && s.debit ? 'debit' : s.action} {inr(s.amount)}
      {' '}· {s.actor} · {s.payable ? 'Books' : 'Earlier record'}
    </p>)}
  </details>
}

function InvoiceRow(props: Invoice) {
  const { row, open } = props
  const { bill, posted, overdue, dueDate } = row
  const applicable: Action[] = posted
    ? (row.due ? ['payment', 'applyAdvance', 'credit', 'debit', 'return'] : ['credit', 'debit', 'return'])
    : ['postBill']
  return <article className="ap-section workspace-stack">
    <div className="books-row"><h3>{bill.supplier} · {bill.invoiceNumber}</h3>
      <span className={overdue ? 'ap-urgent' : ''}>{overdue ? 'Overdue' : 'Due'} · {dueDate || 'Check terms'}</span>
    </div>
    <Facts items={{
      Invoice: bill.invoiceDate, Gross: inr(bill.total), Paid: inr(row.paid), 'Net credits': inr(row.credited),
      [posted ? 'Outstanding' : 'Operational due']: inr(row.due),
      'Supplier credit': row.credit ? inr(row.credit) : undefined, Cost: posted ? inr(row.cost) : undefined,
    }}/>
    <SettlementHistory {...props}/>
    <div className="ap-buttons">{applicable.map(action => <button className={action === applicable[0] ? 'primary' : 'secondary'}
      key={action} onClick={() => open({ action, billId: bill.operationId, supplier: bill.supplier })}>{actions[action]}</button>)}
      {posted && <button className="secondary" onClick={() => open({ action: 'itc', supplier: bill.supplier, billId: bill.operationId })}>
        Open input tax</button>}
    </div>
  </article>
}

function Advances({ report, open }: Props) {
  return <section className="workspace-card workspace-stack">
    <div className="books-row"><h2>Supplier advances</h2>
      <button className="secondary" onClick={() => open({ action: 'advance', supplier: report.supplier })}>Record advance</button>
    </div>
    {!report.advances.length && <p>No advances recorded.</p>}
    {report.advances.map(a => <div key={a.advanceId} className="books-row ap-section">
      <div><strong>{a.supplier} · {a.reference}</strong>
        <p>{a.date} · {inr(a.amount)} paid · {inr(a.remaining)} left</p></div>
      {a.remaining > 0 && <button className="secondary" onClick={() => open({
        action: 'applyAdvance', supplier: a.supplier, advanceId: a.advanceId,
      })}>Use {a.reference}</button>}
    </div>)}
  </section>
}

export function Statement(props: Props) {
  const { report, intent } = props
  const overview = intent.action === 'overview'
  return <>
    {overview && <section className="workspace-card workspace-stack">
      <h2>Awaiting posting · {report.unposted.length}</h2>
      <p>Inventory invoices remain outside the totals above until you approve a posting.</p>
      {!!report.unposted.length && <Facts items={{
        'Unposted gross': inr(sum(report.unposted, r => r.bill.total)),
        'Unposted tax': inr(sum(report.unposted, r => r.bill.tax)),
        'Earlier payments': inr(sum(report.unposted, r => r.paid)),
      }}/>}
      {report.unposted.map(row => <InvoiceRow key={row.bill.operationId} {...props} row={row}/>)}
    </section>}
    <section className="workspace-card workspace-stack">
      <h2>Posted invoices · {report.posted.length}</h2>
      {!report.posted.length && <p>Approved invoices and their balances will appear here.</p>}
      {report.posted.map(row => <InvoiceRow key={row.bill.operationId} {...props} row={row}/>)}
    </section>
    <Advances {...props}/>
  </>
}
