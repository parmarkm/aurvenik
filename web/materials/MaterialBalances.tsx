import type { InventoryBalance, InventoryReview, InventoryView } from '../../shared/inventory'
import { ReportDetails } from './MaterialHistory'
import { materialQuantity, sameMaterial, signed, type OpenDraft } from './stockAction'

type Actions = { admin: boolean; open: OpenDraft }

function PendingReview({ report, admin, open }: Actions & { report: InventoryReview }) {
  const { kind, name } = report
  return <article className="material-line" aria-label={'Pending review of ' + name}>
    <ReportDetails report={report}/>
    {admin && <div className="material-tools">
      <button className="secondary" onClick={() => open({ action: 'reject', kind, name })}>Reject</button>
      <button className="primary" onClick={() => open({ action: 'approve', kind, name })}>Approve</button>
    </div>}
  </article>
}

function StockFigures({ row }: { row: InventoryBalance }) {
  const { kind, received, used, disposed, adjusted, onHand, pending } = row
  return <dl className="material-figures">
    <div><dt>Received</dt><dd>{materialQuantity(received, kind)}</dd></div>
    <div><dt>Used</dt><dd>{materialQuantity(used, kind)}</dd></div>
    <div><dt>Adjusted</dt><dd>{signed(adjusted, kind)}</dd></div>
    <div><dt>Disposed</dt><dd>{materialQuantity(disposed, kind)}</dd></div>
    <div><dt>On hand</dt><dd>{materialQuantity(onHand, kind)}</dd></div>
    <div><dt>Held for review</dt><dd>{materialQuantity(pending, kind)}</dd></div>
  </dl>
}

function Balance({ row, waiting, open }: { row: InventoryBalance; waiting: boolean; open: OpenDraft }) {
  const { name, kind, available } = row
  return <article className="material-balance" aria-label={name + ' · ' + kind}>
    <div className="material-line">
      <div><h3>{name}</h3><p>{kind === 'ingredient' ? 'Ingredient' : 'Packaging'}</p></div>
      <strong className="material-available" data-short={available < 0}>{materialQuantity(available, kind)} available</strong>
    </div>
    <StockFigures row={row}/>
    {available < 0 && <p className="workspace-error">Shortfall recorded. Check deliveries and count the remaining stock.</p>}
    {waiting ? <p>Awaiting admin review</p> : <div className="material-tools">
      <button className="secondary" onClick={() => open({ action: 'count', kind, name })}>Count stock</button>
      <button className="secondary" disabled={available < 1}
        onClick={() => open({ action: 'dispose', kind, name })}>Report disposal</button>
    </div>}
  </article>
}

export function MaterialBalances({ view, ...actions }: Actions & { view: InventoryView }) {
  const pending = view.reviews.filter(report => report.status === 'pending')
  return <>
    {pending.length > 0 && <section className="workspace-card material-pending">
      <h2>Awaiting admin review · {pending.length}</h2>
      {pending.map(report => <PendingReview key={report.operationId} report={report} {...actions}/>)}
    </section>}
    <section className="workspace-card">
      <h2>Material stock</h2>
      {!view.balances.length && <p>No stock recorded yet. Start with a delivery.</p>}
      {view.balances.map(row => <Balance key={row.kind + ':' + row.key} row={row} open={actions.open}
        waiting={pending.some(report => sameMaterial(report, row))}/>)}
    </section>
  </>
}
