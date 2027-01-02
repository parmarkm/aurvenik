import { Member } from './membership/Member'
import { planCode } from '../shared/planCode'
import type { BatchAllocation } from '../shared/stock'
import { Amendment } from './holds/Amendment'
import { HeldOrders } from './holds/HeldOrders'
import { useState } from 'react'
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2, Utensils } from 'lucide-react'
import type { Order } from './order'
import { money } from './format'
import { Photo } from './Photo'
import { canClear, Charge, ClearReview, ReturnReview } from './CounterReview'
import { ReviewTotal } from './pricing/Review'
import { CustomerPicker } from './customerOrder'

function Service({order}: {order: Order}) {
  return <div className="service" role="group" aria-label="Order type">
    <button disabled={order.stockBusy} aria-pressed={order.service === 'Dine in'} onClick={() => order.setService('Dine in')}>
      <Utensils/>Dine in
    </button>
    <button disabled={order.stockBusy} aria-pressed={order.service === 'Takeaway'} onClick={() => order.setService('Takeaway')}>
      <ShoppingBag/>Takeaway
    </button>
  </div>
}

function Line({ line, change, locked, reserved, batches }: {reserved: boolean; batches: BatchAllocation[]; line: Order['lines'][number]; change: Order['change']; locked: boolean}) {
  const { productId, name, quantity, price } = line
  return <li className="order-line">
    <Photo id={productId} name={name}/>
    <span className="line-name">{name}{!line.active && <small className="block archived-note">Archived</small>}{batches.length > 0 && <small className="block">
      {batches.map(batch => planCode(batch.batch) + ' × ' + batch.quantity).join(', ')}
    </small>}{!!line.discount && <small className="block">Saved {money(line.discount)}</small>}</span>
    <b>{money(price * quantity - (line.discount ?? 0))}</b>
    <div className="quantity">
      <button aria-label={'Decrease ' + name} disabled={locked || (reserved && quantity === 1)} onClick={() => change(productId, -1)}><Minus/></button>
      <strong>{quantity}</strong>
      <button aria-label={'Increase ' + name} disabled={locked || !line.active || quantity === 99}
        onClick={() => change(productId, 1)}><Plus/></button>
    </div>
    <button className="remove" disabled={locked || reserved} onClick={() => change(productId, -quantity)}
      aria-label={'Remove ' + name}><Trash2 size={16}/></button>
  </li>
}

function EmptyCart() {
  return <div className="empty-cart">
    <img alt="" src="/empty-order.svg"/>
    <h3>Your order is empty</h3>
    <p>Select items from the menu to get started.</p>
  </div>
}

function Clear({ order }: { order: Order }) {
  const [show, setShow] = useState(false)
  return <>
    <button className="clear" disabled={!canClear(order)} onClick={() => setShow(true)}><Trash2 size={16}/>Clear</button>
    {show && <ClearReview order={order} close={() => setShow(false)}/>}
  </>
}

type BasketProps = { order: Order; enabled: boolean }

function ReturnHold({ order }: { order: Order }) {
  const [show, set] = useState(false)
  return <div className="active-hold">
    <b>{order.resumed?.label}{!!order.resumed?.revision && ' · Rev ' + order.resumed.revision}</b>
    {order.kitchen?.changed && <button onClick={() => order.kitchen?.review()}>Review kitchen amendment</button>}
    <button onClick={() => set(true)}>Put back</button>
    {show && <ReturnReview order={order} close={() => set(false)}/>}
  </div>
}

function CartFooter({ order, enabled }: BasketProps) {
  return <footer className="cart-footer">
    <div className="cart-total">
      <b>Total</b>
      {!!order.count && (order.member?.view.selected
        ? <button className="counter-total-button" disabled={!order.member.enabled}
          onClick={order.member.discount}>{order.member.eligible ? 'Review discount' : 'Check member'}</button>
        : order.pricing && <ReviewTotal review={order.pricing}/>)}
      <strong>{order.member?.blocked && order.count ? '—' : money(order.amount)}</strong>
    </div>
    {order.unavailable && <p className="archived-note" role="alert">Remove unavailable items before charging.</p>}
    <div className="cart-actions">
      <HeldOrders receive order={order} enabled={enabled}/>
      <Charge order={order}/>
    </div>
  </footer>
}

export function Cart({ order, enabled, back, pos }: BasketProps & { back: () => void; pos?: () => void }) {
  return <aside className="cart" aria-label="Current order">
    <div className="cart-head">
      <button aria-label="Back to menu" className="back" onClick={back}><ArrowLeft size={22}/></button>
      <h2>Current order</h2>
      {order.count > 0 && <span className="counter-badge">{order.count}</span>}
      <Clear order={order}/>
    </div>
    <Service order={order}/>
    {order.member && <Member check={order.member} settings={pos}/>}
    <CustomerPicker operationId={order.operationId} count={order.count} member={order.member?.view.selected}
      disabled={order.stockBusy || order.payment !== 'editing' || !!order.receipt}/>
    {order.resumed && <ReturnHold order={order}/>}
    {order.count ? <ul className="order-lines">
      {order.lines.map(line => <Line line={line} change={order.change} batches={order.resumed ? [] : order.stock.allocation.filter(entry => entry.productId === line.productId)} locked={order.stockBusy} reserved={order.heldStock} key={line.productId}/>)}
    </ul> : <EmptyCart/>}
    <Amendment order={order}/>
    <CartFooter order={order} enabled={enabled}/>
  </aside>
}
