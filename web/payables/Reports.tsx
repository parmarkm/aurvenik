import { formatQuantity } from '../../shared/supply'
import { businessDate, time } from '../format'
import { inr } from '../rupee'
import { JournalReview } from './Journal'
import { Facts } from './fields'
import { actions, type Action, type Scope } from './navigation'
import { type Report } from './report'
import { lineLabel } from './sources'
import { CreditFacts } from './TaxFields'

type Props = Scope & { report: Report }
type Line = Report['tax'][number]

export function Unbilled({ book, open, report }: Props) {
  return <section className="workspace-card workspace-stack">
    <h2>Site deliveries</h2>
    <p>Unbilled quantities need a supplier invoice. Unposted quantities are still awaiting recognition in Books.</p>
    {!report.deliveries.length && <p>No accepted deliveries. Receive a lot under Inventory management → Site stock.</p>}
    {report.deliveries.map(lot => <article key={lot.receiptId} className="ap-section workspace-stack">
      <div className="books-row"><h3>{lot.reference} · {lot.supplier}</h3>
        {lot.unposted > 0 && !lot.accrued && <button className="secondary" onClick={() => open({
          action: 'accrue', receiptId: lot.receiptId, supplier: lot.supplier,
        })}>Accrue delivery</button>}
      </div>
      <p>{lot.date} · {book.sites.find(s => s.id === lot.siteId)?.code} · {lot.code} · {lot.lot}</p>
      <Facts items={{
        Accepted: formatQuantity(lot.accepted, lot.kind), Unbilled: formatQuantity(lot.unbilled, lot.kind),
        Unposted: formatQuantity(lot.unposted, lot.kind), 'Accrual left': lot.accrued ? inr(lot.outstanding) : '—',
      }}/>
    </article>)}
  </section>
}

function TaxActions({ line, open }: { line: Line; open: Scope['open'] }) {
  const { row: { bill }, credit, receiptId } = line
  const enabled: Action[] = []
  if (!credit.claimed && !credit.reversed) enabled.push('reviewITC')
  if (credit.eligible) enabled.push('claimITC')
  if (credit.claimed) enabled.push('reverseITC')
  if (credit.reversed) enabled.push('reclaimITC')
  return <div className="ap-buttons">
    {enabled.map(action => <button key={action} className="secondary" onClick={() => open({
      action, receiptId, billId: bill.operationId, supplier: bill.supplier,
    })}>{actions[action]}</button>)}
  </div>
}

function TaxLine({ line, open }: { line: Line; open: Scope['open'] }) {
  const { row: { bill }, receiptId, credit } = line
  const index = bill.lines.findIndex(item => item.receiptId === receiptId)
  const review = credit.review
  return <article className="ap-section workspace-stack">
    <h3>{bill.supplier} · {bill.invoiceNumber} · Line {index + 1}</h3>
    <p>{bill.lines[index] && lineLabel(bill.lines[index])} · Input tax {inr(credit.tax)}</p>
    <CreditFacts credit={credit}/>
    {review ? <div className="ap-line">
      <strong>{review.reviewer} · Review due {review.due}</strong>
      <p>{review.use} · GSTR-2B {review.statement} · IMS {review.ims}</p>
      <p>{review.evidence} · {review.reason}</p>
    </div> : credit.tax > 0 && <p className="ap-urgent">Awaiting evidence and a reviewer.</p>}
    {credit.tax > 0 && <TaxActions line={line} open={open}/>}
  </article>
}

export function InputTax({ report, open, intent }: Props) {
  const lines = report.tax.filter(r => !intent.billId || r.row.bill.operationId === intent.billId)
  return <section className="workspace-card workspace-stack">
    <div className="books-row"><h2>Input tax by invoice line</h2>
      {intent.billId && <button className="secondary" onClick={() => open({ action: 'itc', supplier: report.supplier })}>
        All invoices</button>}
    </div>
    <p>Pending items appear first. GSTR-2B and IMS evidence need a separate credit decision.</p>
    {!lines.length && <p>Post an invoice to start reviewing input tax.</p>}
    {lines.sort((a, b) => b.credit.pending - a.credit.pending).map(line =>
      <TaxLine key={line.row.bill.operationId + line.receiptId} line={line} open={open}/>)}
  </section>
}

export function History({ report, book }: Props) {
  return <section className="workspace-card workspace-stack">
    <h2>Posting history</h2>
    {!report.history.length && <p>No entries in this view.</p>}
    {report.history.toReversed().map(({ effect, change, operationId, actor, at, revision }) => {
      const posting = book.books.entries.find(entry => entry.id === operationId && entry.change.kind === 'journal')
      return <details key={operationId} className="ap-section">
        <summary className="workspace-disclosure">
          #{revision} · {actions[change.action]} · {effect.supplier} {effect.invoiceNumber} · {change.date}
        </summary>
        <div className="workspace-stack">
          <p>{actor} · {businessDate(at)} · {time(at)} IST{posting && ' · Books #' + posting.revision}</p>
          <JournalReview book={book} change={change} effect={effect}/>
          <p>Approval {operationId}</p>
          {!!effect.sourceIds?.length && <p>Sources · {effect.sourceIds.join(', ')}</p>}
        </div>
      </details>
    })}
  </section>
}
