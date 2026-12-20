import type { InventoryBalance, InventoryReview, InventoryView } from '../../shared/inventory'
import type { StockLot } from './stockBook'
import { ReportDetails } from './MaterialHistory'
import { materialQuantity, signed, type OpenDraft } from './stockAction'

type Actions = { lots: StockLot[]; reviewStock: boolean; open: OpenDraft }

function PendingReview({ report, reviewStock, open, lots }: Actions & { report: InventoryReview }) {
  const { kind, name } = report
  return <article className="material-line" aria-label={'Pending review of ' + name}>
    <ReportDetails report={report} lots={lots}/>
    {reviewStock && <div className="material-tools">
      <button className="secondary" onClick={() => open({ action: 'reject', kind, name })}>Reject</button>
      <button className="primary" onClick={() => open({ action: 'approve', kind, name })}>Approve</button>
    </div>}
  </article>
}

function StockFigures({ row }: { row: InventoryBalance }) {
  const { kind, received, used, disposed, adjusted, onHand, pending } = row
  return <dl className="material-figures">
    <div><dt>Received</dt><dd>{materialQuantity(received, kind)}</dd></div>
    {!!row.returned && <div><dt>Returned</dt><dd>{materialQuantity(row.returned, kind)}</dd></div>}
    <div><dt>Used</dt><dd>{materialQuantity(used, kind)}</dd></div>
    <div><dt>Adjusted</dt><dd>{signed(adjusted, kind)}</dd></div>
    <div><dt>Disposed</dt><dd>{materialQuantity(disposed, kind)}</dd></div>
    <div><dt>On hand</dt><dd>{materialQuantity(onHand, kind)}</dd></div>
    <div><dt>Held for review</dt><dd>{materialQuantity(pending, kind)}</dd></div>
  </dl>
}

export function Balance({ row, waiting, open }: { row: InventoryBalance; waiting: boolean; open: OpenDraft }) {
  const { name, kind, available } = row
  return <article className="material-balance" aria-label={name + ' · ' + kind}>
    <div className="material-line">
      <h3>Stock balance</h3>
      <strong className="material-available" data-short={available < 0}>{materialQuantity(available, kind)} available</strong>
    </div>
    <StockFigures row={row}/>
    {!!row.expired && <p className="workspace-error">{materialQuantity(row.expired, kind)} expired. Keep aside for disposal.</p>}
    {available < 0 && <p className="workspace-error">Shortfall recorded. Check deliveries and count the remaining stock.</p>}
    {waiting ? <p>Awaiting stock review</p> : <div className="material-tools">
      <button className="secondary" onClick={() => open({ action: 'count', kind, name })}>Count stock</button>
      <button className="secondary" disabled={row.onHand <= 0}
        onClick={() => open({ action: 'dispose', kind, name })}>Report disposal</button>
    </div>}
  </article>
}

export function PendingReports({ view, ...actions }: Actions & { view: InventoryView }) {
  const pending = view.reviews.filter(report => report.status === 'pending')
  return <>
    {pending.length > 0 && <section className="workspace-card material-pending">
      <h2>Awaiting stock review · {pending.length}</h2>
      {pending.map(report => <PendingReview key={report.operationId} report={report} {...actions}/>)}
    </section>}
  </>
}
