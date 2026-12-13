import { HeldOrders } from './holds/HeldOrders'
import { useState } from 'react'
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag, Trash2, Utensils } from 'lucide-react'
import type { Order } from './order'
import { money } from './format'
import { Photo } from './Photo'
import { Modal } from './Modal'

function Service({order}: {order: Order}) {
  return <div className="service" role="group" aria-label="Order type">
    <button aria-pressed={order.service === 'Dine in'} onClick={() => order.setService('Dine in')}>
      <Utensils/>Dine in
    </button>
    <button aria-pressed={order.service === 'Takeaway'} onClick={() => order.setService('Takeaway')}>
      <ShoppingBag/>Takeaway
    </button>
  </div>
}

function Line({ line, change }: {line: Order['lines'][number]; change: Order['change']}) {
  const { productId, name, quantity, price } = line
  return <li className="order-line">
    <Photo id={productId} name={name}/>
    <span className="line-name">{name}{!line.active && <small className="block archived-note">Archived</small>}</span><b>{money(price * quantity)}</b>
    <div className="quantity">
      <button aria-label={'Decrease ' + name} onClick={() => change(productId, -1)}><Minus/></button>
      <strong>{quantity}</strong>
      <button aria-label={'Increase ' + name} disabled={!line.active || quantity === 99}
        onClick={() => change(productId, 1)}><Plus/></button>
    </div>
    <button className="remove" onClick={() => change(productId, -quantity)}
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
    <button className="clear" disabled={!order.count} onClick={() => setShow(true)}><Trash2 size={16}/>Clear</button>
    {show && <Modal title="Clear this order?" close={() => setShow(false)}>
      <p>All items will be removed from the current order.</p>
      <div className="actions">
        <button className="secondary" onClick={() => setShow(false)}>Cancel</button>
        <button className="primary" onClick={() => { order.clear(); setShow(false) }}>Clear order</button>
      </div>
    </Modal>}
  </>
}

type BasketProps = { order: Order; enabled: boolean }

function ReturnHold({ order }: { order: Order }) {
  const [show, set] = useState(false)
  return <div className="active-hold">
    <b>{order.resumed?.label}</b>
    <button onClick={() => set(true)}>Put back</button>
    {show && <Modal title="Return to held orders?" close={() => set(false)}>
      <p>The originally held order will stay saved. Any changes since resuming it will be lost.</p>
      <div className="actions">
        <button className="secondary" onClick={() => set(false)}>Cancel</button>
        <button className="primary" onClick={order.release}>Return original</button>
      </div>
    </Modal>}
  </div>
}

function CartFooter({ order, enabled }: BasketProps) {
  return <footer className="cart-footer">
    <div className="cart-total"><b>Total</b><strong>{money(order.amount)}</strong></div>
    {order.unavailable && <p className="archived-note" role="alert">Remove unavailable items before charging.</p>}
    <div className="cart-actions">
      <HeldOrders receive order={order} enabled={enabled}/>
      <button className="primary charge" onClick={order.confirm} disabled={!order.count || order.unavailable}>
        Charge<ArrowRight size={20}/>
      </button>
    </div>
  </footer>
}

export function Cart({ order, enabled, back }: BasketProps & { back: () => void }) {
  return <aside className="cart" aria-label="Current order">
    <div className="cart-head">
      <button aria-label="Back to menu" className="back" onClick={back}><ArrowLeft size={22}/></button>
      <h2>Current order</h2>
      {order.count > 0 && <span className="counter-badge">{order.count}</span>}
      <Clear order={order}/>
    </div>
    <Service order={order}/>
    {order.resumed && <ReturnHold order={order}/>}
    {order.count ? <ul className="order-lines">
      {order.lines.map(line => <Line line={line} change={order.change} key={line.productId}/>)}
    </ul> : <EmptyCart/>}
    <CartFooter order={order} enabled={enabled}/>
  </aside>
}
