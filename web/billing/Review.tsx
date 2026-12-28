import type { BillApproval, BillingPreview as Preview, BillingView, BillOrder } from '../../shared/billing'
import { inr } from '../rupee'
import { BillingPreview } from '../billingPrint'
import { SettingsReview, TermSummary } from './Settings'
import { source, stamp } from './navigation'

function Journal({ journal }: Pick<Preview, 'journal'>) {
  if (!journal || !('lines' in journal)) return null
  return <section className="workspace-stack billing-section">
    <h3>Journal · {journal.date}</h3>
    <p>{journal.narration}</p>
    <div className="workspace-table-scroll"><table className="workspace-table">
      <thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead>
      <tbody>{journal.lines.map((line, i) => <tr key={i}>
        <th scope="row">{line.code}</th><td>{line.side === 'debit' && inr(line.paise)}</td>
        <td>{line.side === 'credit' && inr(line.paise)}</td>
      </tr>)}</tbody>
    </table></div>
    <p>Check the opening balances before your first posting. Confirming records a practice journal.</p>
  </section>
}

function Reservation({ order, view }: { order: BillOrder; view: BillingView }) {
  const { buyer } = order
  return <>
    <p>{view.sites.find(site => site.id === order.siteId)?.code} · {order.market} · {order.channel} · {order.settlement}</p>
    {buyer && <p>{buyer.name} · {buyer.address} · {buyer.state} · {buyer.pin} {buyer.gstin}</p>}
    <ul className="books-list">{order.lines.map(line => {
      const product = view.menu.products.find(item => line.productId === item.id)
      return <li key={line.productId}>
        <div><strong>{line.quantity} × {product?.name ?? line.productId}</strong>
          <p>{line.activity} · {line.supply} · {line.place} in {line.placeState}</p></div>
        <p>{line.inclusive ? 'Inclusive' : 'Exclusive'} · Discount {inr(line.discount)}</p>
      </li>
    })}</ul>
    <p>This changes reserved stock only. Verify current price and tax at fulfilment.</p>
  </>
}

export type Approval = { input: BillApproval; preview: Preview }

function Effect({ input }: Approval) {
  const change = input.change
  switch (change.kind) {
    case 'credit':
    case 'debit': return <p>Adjust the ledger only. This does not return stock or move money.</p>
    case 'preorder': return <p>Reserve eligible stock for {stamp(change.readyAt)}.</p>
    case 'cancel': return <p>Release this reservation. Reason · {change.reason}</p>
    case 'issue': if (change.order.receipt) return <p>Use receipt #{change.order.receipt}. No new payment or stock movement.</p>
  }
  return null
}

function Allocations({ view, preview }: { view: BillingView; preview: Preview }) {
  if (!preview.batches?.length) return null
  return <section>
    <h3>Outlet allocation</h3>
    <ul className="books-list">{preview.batches.map(item => {
      const product = view.menu.products.find(p => p.id === item.productId)
      return <li key={item.batch}>Batch #{item.batch} × {item.quantity} · {product?.name ?? item.productId}</li>
    })}</ul>
  </section>
}

export function Review({ view, approval }: { view: BillingView; approval: Approval }) {
  const { preview, input: { change } } = approval
  if (change.kind === 'setup') return <SettingsReview policy={change.policy} accounts={preview.accounts}/>
  const sourceRow = 'original' in change && view.rows.find(row => row.id === change.original)
  const order = preview.order ?? (change.kind === 'preorder' ? change.order : undefined)
  return <>
    {sourceRow && <p>Original · {source(sourceRow)} {sourceRow.readyAt && stamp(sourceRow.readyAt)}</p>}
    <Effect {...approval}/>
    {!!preview.advance && <p>Advance held for refund {inr(preview.advance)}. The liability stays on this booking.</p>}
    {preview.document ? <BillingPreview document={preview.document}/> : <>
      {order && <Reservation {...{ order, view }}/>}
      {preview.terms && <TermSummary terms={preview.terms}/>}
    </>}
    <Allocations {...{ view, preview }}/>
    <Journal journal={preview.journal}/>
    {preview.document && (change.kind === 'issue' || change.kind === 'fulfil') && !preview.document.order.receipt &&
      <p>{preview.document.order.settlement === 'cash' ? preview.document.advance ? 'Confirm after receiving any remaining balance in cash.' : 'Confirm only after receiving cash.' : 'This creates a receivable.'}
        {' '}Stock and recipe usage will be posted now.</p>}
  </>
}
