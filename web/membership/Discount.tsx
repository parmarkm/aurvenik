import type { MemberDiscountResult } from '../../shared/memberDiscount'
import { Modal } from '../Modal'
import { inr } from '../rupee'
import type { MemberCheck } from './useMemberCheck'

type Total = MemberDiscountResult['total']
type Review = NonNullable<MemberCheck['view']['discount']>

function Items({ lines }: Pick<Total, 'lines'>) {
  return <ul className="member-lines">
    {lines.map(line => <li key={line.productId}>
      <div className="member-amount"><b>{line.quantity} × {line.name}</b><b>{inr(line.original - line.saving)}</b></div>
      <p>{line.eligible ? 'Eligible for extra' : 'Lifetime only · Excluded from extra'} · Save {inr(line.saving)}</p>
    </li>)}
  </ul>
}

function Taxes({ gst }: Pick<Total, 'gst'>) {
  if (!gst) return <p>Menu estimate · GST unavailable</p>
  return <>
    <div className="member-amount"><span>Before tax</span><span>{inr(gst.base)}</span></div>
    {Object.entries(gst.tax).map(([name, amount]) => amount > 0 &&
      <div className="member-amount" key={name}><span>{name.toUpperCase()} included</span><span>{inr(amount)}</span></div>)}
    {gst.rounding !== 0 && <div className="member-amount"><span>Rounding</span><span>{inr(gst.rounding)}</span></div>}
  </>
}

function Quote({ result }: { result: MemberDiscountResult }) {
  const { lifetime, extra, potential, remaining, total } = result
  return <div className="member-quote" aria-live="polite">
    <div className="member-quote-total">
      <div className="member-amount"><b>Member rate · {total.rateBps / 100}%</b><b>Save {inr(total.saving)}</b></div>
      <div className="member-amount"><strong>After discount</strong><strong>{inr(total.payable)}</strong></div>
    </div>
    <Items lines={total.lines}/>
    <div className="member-savings">
      <div className="member-amount"><span>Menu total</span><b>{inr(total.original)}</b></div>
      <div className="member-amount"><span>Lifetime saving</span><span>{inr(-lifetime)}</span></div>
      <div className="member-amount"><span>Extra saving</span><span>{inr(-extra)}</span></div>
      <Taxes gst={total.gst}/>
    </div>
    <p>{potential > extra && <>Monthly cap limits the extra saving from {inr(potential)} to {inr(extra)}. </>}
      {inr(remaining)} available this month. This preview uses ₹0.</p>
  </div>
}

export function Discount({ check, review }: { check: MemberCheck; review: Review }) {
  const { result, error } = review
  return <Modal title="Member discount" close={check.close}>
    <div className="member-panel">
      <p className="member-practice">Preview only · Charge still uses the regular price.</p>
      {result ? <Quote result={result}/> : error ? <p role="alert">{error}</p> :
        <p role="status">Checking the member discount…</p>}
      {result || error ? <div className="member-quote-actions">
        <button className="secondary" onClick={check.discount}>{error ? 'Try again' : 'Refresh discount'}</button>
        <button className="primary" onClick={check.close}>Back to basket</button>
      </div> : <button className="secondary" onClick={check.close}>Cancel review</button>}
    </div>
  </Modal>
}
