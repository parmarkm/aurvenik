import { useEffect, useRef } from 'react'
import { RefreshCw } from 'lucide-react'
import { cartCode, type CartPrompt } from '../../shared/cartPrompt'
import { releaseCartSchema, type RecoverableCart } from '../../shared/carts'
import { businessDate, money, sum, time } from '../format'
import type { Order } from '../order'
import { useStaff } from '../StaffGate'
import { useCartList, type CartChoice } from './cartList'
import { useCartAction, type CartControl } from './cartAction'
import './carts.css'

type Details = { order: Order; cart: RecoverableCart }
type Action = ReturnType<typeof useCartAction>

function CartSummary({ order, cart }: Details) {
  const lines = cart.items.map(order.priceLine)
  const { owner, service, updatedAt, orderId } = cart
  return <div className="cart-summary">
    <div><strong>Cart {cartCode(orderId)}</strong>
      {orderId === order.operationId && <span>Current</span>}
      <b>{lines.every(line => line.active) ? money(sum(lines)) : 'Check items'}</b>
    </div>
    <small>{owner ?? 'Unknown operator'} · {service}</small>
    {updatedAt && <small>{businessDate(updatedAt)} · {time(updatedAt)} IST</small>}
    {lines.map(line => <div key={line.productId}>
      <span>{line.quantity} × {line.name}</span>
      <span>{line.active ? money(line.price * line.quantity) : 'Archived'}</span>
    </div>)}
    {cart.allocation.map(pick => <small key={pick.batch}>Batch #{pick.batch} · {pick.quantity} reserved</small>)}
  </div>
}

function canRecover(order: Order) {
  return !order.count && !order.resumed && !order.stockBusy && order.payment === 'editing'
}

type Entry = Details & { admin: boolean; choose: (choice: CartChoice) => void }

function CartEntry({ cart, order, admin, choose }: Entry) {
  const code = cartCode(cart.orderId)
  return <li>
    <CartSummary order={order} cart={cart}/>
    <div className="actions">
      <button className="secondary" disabled={!canRecover(order)} aria-label={'Recover cart ' + code}
        onClick={() => choose({ cart, action: 'recover' })}>Recover</button>
      {admin && <button className="secondary cart-release" aria-label={'Release cart ' + code}
        onClick={() => choose({ cart, action: 'release' })}>Release</button>}
    </div>
  </li>
}

function ReleaseFields({ state }: { state: Action }) {
  return <>
    <p className="workspace-error">Releasing closes the cart and frees its reservations. Check with the cashier that no payment is in progress and no customer is waiting.</p>
    <fieldset disabled={state.busy || !!state.pending || state.stale} className="hold-inbox">
      <label className="workspace-label">Reason for release
        <input className="workspace-control" value={state.reason} required maxLength={240}
          onChange={event => state.edit(event.currentTarget.value)}/>
      </label>
      <label className="cart-check"><input type="checkbox" checked={state.checked}
        onChange={event => state.check(event.currentTarget.checked)}/>I verified this cart was abandoned</label>
    </fieldset>
  </>
}

function ReviewButtons({ state, release, back }: { state: Action; release: boolean; back: () => void }) {
  const invalid = release && (!state.checked || !releaseCartSchema.shape.reason.safeParse(state.reason).success)
  const caption = (state.pending ? 'Retry ' : 'Confirm ') + (release ? 'release' : 'recovery')
  return <>
    {state.error && <p role="alert">{state.error}</p>}
    {state.stale ? <button className="secondary" onClick={back}>Refresh carts</button> :
      <div className="actions">
        {!state.pending && <button className="secondary" disabled={state.busy} onClick={back}>Cancel</button>}
        <button className={release ? 'primary discard-hold' : 'primary'} onClick={state.submit}
          disabled={state.busy || invalid}>{state.busy ? 'Checking…' : caption}</button>
      </div>}
  </>
}

type Review = CartControl & { choice: CartChoice; back: () => void }

function CartReview({ choice, back, ...control }: Review) {
  const state = useCartAction(control, choice)
  const release = choice.action === 'release'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <section className="open-carts hold-inbox">
    <h3 ref={heading} tabIndex={-1}>{release ? 'Release abandoned cart' : 'Recover cart'}</h3>
    <CartSummary order={control.order} cart={choice.cart}/>
    {!choice.cart.owner && <p>Older cart. Check the service type and current prices.</p>}
    {release ? <ReleaseFields state={state}/> :
      <p>Check that the original counter has stopped serving this cart. Recovery moves control here and keeps its reservations. Review prices before charging.</p>}
    <ReviewButtons state={state} release={release} back={back}/>
  </section>
}

export function OpenCarts({ request, ...control }: CartControl & { request?: CartPrompt }) {
  const { order } = control
  const admin = useStaff().user?.role === 'admin'
  const { carts, error, choice, choose, reload } = useCartList(admin, request)
  if (choice && (choice.action === 'recover' ? canRecover(order) : admin)) {
    return <CartReview {...control} choice={choice} back={reload}/>
  }
  return <section className="open-carts hold-inbox">
    <div className="cart-list-head">
      <h3>Open carts</h3>
      <button className="secondary" disabled={!carts && !error} onClick={reload}>
        <RefreshCw size={15}/>Refresh carts
      </button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!carts && !error && <p role="status">Loading open carts…</p>}
    {carts && !carts.length && <p>No open carts to recover.</p>}
    {!!carts?.length && !canRecover(order) && <p>Finish or hold the current order before recovering another cart.</p>}
    <ul>{carts?.map(cart => <CartEntry key={cart.orderId} order={order} cart={cart} choose={choose} admin={admin}/>)}</ul>
  </section>
}
