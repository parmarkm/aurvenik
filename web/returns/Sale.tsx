import type { ReturnRequest, ReturnView } from '../../shared/returns'
import { businessDate, receiptNumber, time } from '../format'
import { inr } from '../rupee'

export const reasons = { quality: 'Quality issue', 'wrong-order': 'Wrong order', 'customer-request': 'Customer request' }
export const outcomes = { quarantined: 'All items returned and set aside', 'not-returned': 'No goods returned' }
const date = (at: string) => businessDate(at) + ' · ' + time(at) + ' IST'

export function Decision({ request }: { request: ReturnRequest | NonNullable<ReturnView['approval']> }) {
  if ('reason' in request) return <p>{reasons[request.reason]} · {outcomes[request.disposition]}</p>
  return request.reference && <p>Digital reference {request.reference}</p>
}

function Tenders({ tender }: Pick<ReturnView, 'tender'>) {
  return <div className="return-tenders">
    {tender.cash > 0 && <span>Cash <strong>{inr(tender.cash)}</strong></span>}
    {tender.upi > 0 && <span>UPI <strong>{inr(tender.upi)}</strong></span>}
    {tender.card > 0 && <span>Card <strong>{inr(tender.card)}</strong></span>}
  </div>
}

export function Original({ view }: { view: ReturnView }) {
  return <section className="return-original" aria-label="Original sale">
    <div>
      <h3>Receipt {receiptNumber(view.receipt)} · {view.outlet}</h3>
      <p>Bill {view.invoice} · {date(view.soldAt)}</p>
    </div>
    <ul>{view.lines.map(({ name, quantity }, index) => <li key={index}>{quantity} × {name}</li>)}</ul>
    {view.batches && <p>{view.batches.map(row => 'Batch ' + row.batch + ' × ' + row.quantity).join(' · ')}</p>}
    <div className="return-amount">
      <p>Base {inr(view.base)} · Tax {inr(view.tax)}</p>
      <strong>Paid {inr(view.total)}</strong>
    </div>
    <Tenders tender={view.tender}/>
    {!!view.credits.length && <p>Credit notes · {view.credits.join(', ')}</p>}
  </section>
}

export function History({ view }: { view: ReturnView }) {
  const { approval, payout } = view
  if (!approval) return null
  return <section className="workspace-card workspace-stack">
    <h2 role="status">{payout ? 'Refund recorded' : 'Return approved · awaiting payout'}</h2>
    <div><Decision request={approval}/><p>Approved {date(approval.at)}</p></div>
    {payout && <div className="workspace-status">
      <strong>{inr(view.total)} returned · Journal {payout.journal}</strong>
      <p>{date(payout.at)}</p>
      {payout.reference && <p>Digital reference {payout.reference}</p>}
      <p>Check Night close and recount if needed.</p>
    </div>}
  </section>
}
