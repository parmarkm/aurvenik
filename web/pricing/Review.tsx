import type { CounterTotal } from '../../shared/counterTotal'
import { Modal } from '../Modal'
import { inr } from '../rupee'
import type { useTotalReview } from './useTotalReview'
import './review.css'

type Line = CounterTotal['lines'][number]
type Tax = NonNullable<Line['gst']>

function treatment(gst: Tax) {
  if (gst.treatment === 'exempt') return 'GST exempt'
  if (gst.treatment === 'nil') return 'Nil-rated'
  return gst.gstBps / 100 + '% GST' + (gst.cessBps ? ' + ' + gst.cessBps / 100 + '% cess' : '')
}

function Item({ line, offer }: { line: Line; offer: boolean }) {
  return <li>
    <div className="counter-price-row"><b>{line.quantity} × {line.name}</b><b>{inr(line.original - line.saving)}</b></div>
    <p>{inr(line.price)} each{offer && (line.eligible ? ' · Saved ' + inr(line.saving) : ' · Excluded')}</p>
    {line.gst && <p>{inr(line.gst.base)} before tax · {treatment(line.gst)}</p>}
  </li>
}

function Summary({ total }: { total: CounterTotal }) {
  const { original, saving, rateBps, gst, payable } = total
  return <div className="counter-price-summary">
    <div className="counter-price-row"><span>Menu total</span><b>{inr(original)}</b></div>
    {rateBps && <div className="counter-price-row savings"><span>Discount · {rateBps / 100}%</span><b>{inr(-saving)}</b></div>}
    {gst ? <>
      <div className="counter-price-row"><span>Before tax</span><span>{inr(gst.base)}</span></div>
      {rateBps && <p>Eligible amount before tax · {inr(gst.eligibleNet)}</p>}
      {Object.entries(gst.tax).map(([name, amount]) => amount > 0 &&
        <div className="counter-price-row" key={name}><span>{name.toUpperCase()} included</span><span>{inr(amount)}</span></div>)}
      {gst.rounding !== 0 && <div className="counter-price-row"><span>Rounding</span><span>{inr(gst.rounding)}</span></div>}
    </> : <p className="counter-price-note"><b>GST unavailable</b> · Automatic billing is off. Only menu prices are shown.</p>}
    <div className="counter-price-row counter-price-due"><b>Payable</b><b>{inr(payable)}</b></div>
    {rateBps && <p className="counter-price-note">Practice discount only. Charge uses the full menu price.</p>}
  </div>
}

export function ReviewTotal({ review }: { review: ReturnType<typeof useTotalReview> }) {
  const { view, open, close, enabled } = review
  const result = view?.result
  return <>
    <button className="counter-total-button" onClick={open} disabled={!enabled}>Review total</button>
    {view && <Modal title="Bill breakdown" close={close}>
      {result ? <>
        <ul className="counter-price-lines">{result.lines.map(line =>
          <Item key={line.productId} line={line} offer={!!result.rateBps}/>)}</ul>
        <Summary total={result}/>
      </> : view.error ? <p className="counter-price-note" role="alert">{view.error}</p> :
        <p role="status">Checking prices and GST…</p>}
      <div className="actions">
        {view.error && <button className="secondary" onClick={open} disabled={!enabled}>Try again</button>}
        <button className="primary" onClick={close}>Back to basket</button>
      </div>
    </Modal>}
  </>
}
