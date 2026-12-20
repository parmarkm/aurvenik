import type { ShortageReport } from '../../shared/shortages'
import { businessDate, time } from '../format'
import { ShortageReview, type ReviewControls } from './ShortageReview'
import { useReview, type Choice, type Props } from './useShortageReview'
export type { ShortageRequest } from './useShortageReview'
import './shortages.css'

function ReportSummary({ report }: { report: ShortageReport }) {
  const { number, name, location, batch, expected, counted, quantity, status } = report
  const label = status === 'pending' ? 'on hold' : status
  const amount = report.foundQuantity && report.foundQuantity < quantity ? report.foundQuantity + ' of ' + quantity : quantity
  return <div className="shortage-summary">
    <div>
      <h3>{name} · Batch #{batch}</h3>
      <p>Shortage #{number} · {location === 'bakery' ? 'Bakery' : 'Outlet'} · {businessDate(report.day)} close</p>
      {report.fromShortage && <p>Remaining from shortage #{report.fromShortage}</p>}
    </div>
    <div className="shortage-count">
      <strong data-state={status}>{amount} {label}</strong>
      <p>Expected {expected} · Counted {counted}</p>
    </div>
  </div>
}

function ReportOrigin({ report }: { report: ShortageReport }) {
  const at = report.reportedAt
  return <p className="shortage-origin">Reported by {report.reportedBy} · {businessDate(at)} · {time(at)} IST</p>
}

function Resolved({ reports, focused }: { reports: ShortageReport[]; focused: boolean }) {
  if (!reports.length) return null
  return <details className="shortage-history" open={focused || undefined}>
    <summary className="workspace-disclosure">Resolved shortages ({reports.length})</summary>
    {reports.map(report => <article key={report.number} aria-label={'Shortage #' + report.number}>
      <ReportSummary report={report}/>
      <ReportOrigin report={report}/>
      <p>Reviewed by {report.decidedBy}
        {report.decidedAt && <> · {businessDate(report.decidedAt)} · {time(report.decidedAt)} IST</>}
      </p>
      <p className="shortage-reason">{report.reason}</p>
    </article>)}
  </details>
}

type RowProps = ReviewControls & ReturnType<typeof useReview> & { report: ShortageReport }

function ReviewButtons({ report, busy, draft, open }: RowProps) {
  const choose = (decision: Choice['decision']) => open({ action: 'shortage', number: report.number, decision })
  return <div className="workspace-fields shortage-actions">
    <button type="button" className="secondary" disabled={busy || !!draft} onClick={() => choose('found')}>Mark found</button>
    <button type="button" className="secondary" disabled={busy || !!draft || !!report.conflict}
      onClick={() => choose('missing')}>Confirm missing</button>
  </div>
}

function Pending(props: RowProps) {
  const { report, canReview, draft } = props
  return <article aria-label={'Shortage #' + report.number}>
    <div className="shortage-line">
      <div>
        <ReportSummary report={report}/>
        <ReportOrigin report={report}/>
      </div>
      {canReview && draft?.number !== report.number && <ReviewButtons {...props}/>}
    </div>
    {!!report.conflict && <p className="workspace-error" role="alert">
      Stock conflict · {report.conflict} {report.conflict === 1 ? 'unit' : 'units'} short.
      Check reservations, waste and earlier stock movements before confirming a loss.
    </p>}
    {canReview && draft?.number === report.number && <ShortageReview {...props} decision={draft.decision}
      initialReason={draft.reason} initialQuantity={draft.foundQuantity}/>}
  </article>
}

export function ShortagePanel(props: Props) {
  const review = useReview(props)
  const { reports, request, target } = review
  if (props.locations && !review.loaded && !review.error) return <p role="status">Loading stock shortages…</p>
  if (!props.locations && !reports.length && !request && !review.message) return null
  const pending = reports.filter(row => row.status === 'pending')
  const resolved = reports.filter(row => row.status !== 'pending')
  return <section ref={review.panel} tabIndex={-1} className="workspace-card shortage-panel" aria-labelledby="shortage-title">
    <header>
      <h2 id="shortage-title">Stock shortages</h2>
      {pending.length > 0 && <span>{pending.length} pending</span>}
      {target && <button className="secondary" disabled={props.busy || !!review.draft}
        onClick={() => review.show()}>Show all shortages</button>}
    </header>
    {review.message && <p role="alert" className="workspace-error">{review.message}</p>}
    {pending.length ? <p>These units stay on hold across trading days until a reviewer resolves them.</p>
      : !target && !review.message && <p>No stock shortages awaiting review.</p>}
    {pending.map(report => <Pending key={report.number} {...props} {...review} report={report}/>)}
    <Resolved key={target} reports={resolved} focused={!!target}/>
  </section>
}
