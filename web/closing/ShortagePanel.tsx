import { useEffect, useRef, useState } from 'react'
import type { ClosingRequest } from '../../shared/closingPrompt'
import type { ShortageReport } from '../../shared/shortages'
import { businessDate, time } from '../format'
import { ShortageReview, type ReviewControls } from './ShortageReview'
import { useShortageFeed } from './useShortageFeed'
import './shortages.css'

type Choice = Extract<ClosingRequest, { action: 'shortage' }>
export type ShortageRequest = Choice | { action: 'shortages' }
type Props = ReviewControls & { revision: number; reports: ShortageReport[]; admin: boolean; request?: ShortageRequest }

function unavailable({ reports, admin }: Props, choice: Choice, draft?: Choice) {
  if (!admin) return 'Only an admin can review stock shortages.'
  const report = reports.find(row => row.number === choice.number)
  if (!report) return 'Shortage #' + choice.number + ' was not found. Refresh and check the report number.'
  if (report.status !== 'pending') return 'Shortage #' + report.number + ' was already marked ' + report.status + '.'
  if (choice.foundQuantity && choice.foundQuantity > report.quantity) return 'Units found exceed the quantity on hold.'
  if (draft && (draft.number !== choice.number || draft.decision !== choice.decision || choice.reason || choice.foundQuantity)) {
    return 'Finish or cancel the review of shortage #' + draft.number + ' before starting another.'
  }
  if (choice.decision === 'missing' && report.conflict) return 'Check the stock conflict on shortage #' + report.number + ' first.'
}

function usePromptReview(request: ShortageRequest | undefined, open: (choice: Choice) => boolean, clear: () => void) {
  const panel = useRef<HTMLElement>(null)
  const delivered = useRef<ShortageRequest>(undefined)
  useEffect(() => {
    if (!request || request === delivered.current) return
    delivered.current = request
    if (request.action === 'shortages') clear()
    else if (open(request)) {
      panel.current?.querySelector<HTMLElement>('input, textarea')?.focus()
      return
    }
    panel.current?.focus()
  })
  return panel
}

function useReview(input: Props) {
  const [selected, select] = useState<Choice>()
  const feed = useShortageFeed(input, !!selected || input.busy)
  const props = { ...input, ...feed }
  const draft = props.reports.some(row => row.number === selected?.number && row.status === 'pending') ? selected : undefined
  const [message, warn] = useState('')
  function open(choice: Choice) {
    const error = unavailable(props, choice, draft)
    warn(error ?? '')
    if (!error) select(choice)
    return !error
  }
  const panel = usePromptReview(props.request, open, () => warn(''))
  return { panel, draft, ...feed, message: message || feed.error, open, cancel: () => { select(undefined); warn('') } }
}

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

function Resolved({ reports }: { reports: ShortageReport[] }) {
  if (!reports.length) return null
  return <details className="shortage-history">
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

type RowProps = ReviewControls & ReturnType<typeof useReview> & { report: ShortageReport; admin: boolean }

function ReviewButtons({ report, busy, draft, open }: RowProps) {
  const choose = (decision: Choice['decision']) => open({ action: 'shortage', number: report.number, decision })
  return <div className="workspace-fields shortage-actions">
    <button type="button" className="secondary" disabled={busy || !!draft} onClick={() => choose('found')}>Mark found</button>
    <button type="button" className="secondary" disabled={busy || !!draft || !!report.conflict}
      onClick={() => choose('missing')}>Confirm missing</button>
  </div>
}

function Pending(props: RowProps) {
  const { report, admin, draft } = props
  return <article aria-label={'Shortage #' + report.number}>
    <div className="shortage-line">
      <div>
        <ReportSummary report={report}/>
        <ReportOrigin report={report}/>
      </div>
      {admin && draft?.number !== report.number && <ReviewButtons {...props}/>}
    </div>
    {!!report.conflict && <p className="workspace-error" role="alert">
      Stock conflict · {report.conflict} {report.conflict === 1 ? 'unit' : 'units'} short.
      Check reservations, waste and earlier stock movements before confirming a loss.
    </p>}
    {admin && draft?.number === report.number && <ShortageReview {...props} decision={draft.decision}
      initialReason={draft.reason} initialQuantity={draft.foundQuantity}/>}
  </article>
}

export function ShortagePanel(props: Props) {
  const review = useReview(props)
  const { reports, request } = review
  if (!reports.length && !request && !review.message) return null
  const pending = reports.filter(row => row.status === 'pending')
  const resolved = reports.filter(row => row.status !== 'pending')
  return <section ref={review.panel} tabIndex={-1} className="workspace-card shortage-panel" aria-labelledby="shortage-title">
    <header>
      <h2 id="shortage-title">Stock shortages</h2>
      {pending.length > 0 && <span>{pending.length} pending</span>}
    </header>
    {review.message && <p role="alert" className="workspace-error">{review.message}</p>}
    {pending.length ? <p>These units stay on hold across trading days until an admin reviews them.</p>
      : <p>No stock shortages awaiting review.</p>}
    {pending.map(report => <Pending key={report.number} {...props} {...review} report={report}/>)}
    <Resolved reports={resolved}/>
  </section>
}
