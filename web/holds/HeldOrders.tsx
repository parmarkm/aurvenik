import { Cancellation, Cancellations } from './Cancellation'
import { pendingCancellation } from './useCancellation'
import { OpenCarts } from './OpenCarts'
import { useState } from 'react'
import { pendingHold } from './pending'
import { useComposer } from '../PromptRoute'
import { KitchenPreview } from './KitchenTicket'
import { Bookmark, ChefHat, ChevronRight, History, Trash2 } from 'lucide-react'
import type { Held } from '../../shared/holds'
import { Modal } from '../Modal'
import { Prompt } from '../Prompt'
import { money, sum, time } from '../format'
import type { Order } from '../order'
import { useHolds, type Holds } from './useHolds'
import './holds.css'

type Props = { receive?: boolean; order: Order; enabled: boolean }
type Control = { order: Order; holds: Holds }

function Review({ order, holds }: Control) {
  const { held } = holds.selected!
  const lines = held.items.map(order.priceLine)
  return <>
    <div className="hold-review">
      <h3>{held.label}</h3>
      <p>{held.service} · {time(held.createdAt)} IST</p>
      {lines.map(line => <div key={line.productId}>
        <span>{line.quantity} × {line.name}</span>
        <b>{line.active ? money(line.price * line.quantity) : 'Archived'}</b>
      </div>)}
      <div><b>Current total</b><b>{money(sum(lines))}</b></div>
    </div>
    <p>Review current prices and remove any archived items before charging.</p>
    <div className="actions">
      <button className="secondary" disabled={holds.busy} onClick={() => holds.manual()}>Cancel</button>
      <button className="primary" disabled={holds.busy} onClick={holds.confirm}>
        Resume order
      </button>
    </div>
  </>
}

function Holding({ order, holds }: Control) {
  return <div className="holding">
    {order.member?.view.selected && <p>Check membership again when you resume this order.</p>}
    <b>{order.service} · {order.count} {order.count === 1 ? 'item' : 'items'} · {money(order.amount)}</b>
    <div>
      <input aria-label="Order label" value={holds.label} maxLength={40} placeholder="e.g. Table 4"
        onChange={e => holds.change(e.target.value)}/>
      <button className="primary" disabled={holds.busy || !holds.label.trim()} onClick={holds.confirm}>Hold order</button>
    </div>
  </div>
}

function Entry({ item, holds, order }: Control & { item: Held }) {
  const lines = item.items.map(order.priceLine)
  return <li className="hold-row">
    <button className="hold-pick" aria-label={'Resume ' + item.label} disabled={!holds.canResume}
      onClick={() => holds.manual({ action: 'resume', held: item })}>
      <span><strong>{item.label}</strong><small>{item.service} · {time(item.createdAt)}</small></span>
      <b>{money(sum(lines))}</b>
      <ChevronRight size={17}/>
    </button>
    <button className="hold-ticket" title="Kitchen ticket" aria-label={'Kitchen ticket for ' + item.label}
      onClick={() => holds.manual({ action: 'ticket', held: item })}><ChefHat size={18}/></button>
    <button className="hold-delete" aria-label={'Discard ' + item.label}
      onClick={() => holds.manual({ action: 'discard', held: item })}><Trash2 size={17}/></button>
  </li>
}

function Inbox({ order, holds, enabled, lookup }: Control & Props & { lookup: () => void }) {
  const { entries, prompt, canHold, canResume, busy } = holds
  if (!entries) return holds.error ? null : <p role="status">Loading held orders…</p>
  return <fieldset className="hold-inbox" disabled={busy}>
    <Prompt task="hold" label="Held order instructions" value={prompt.value}
      placeholder={!enabled ? 'Show open carts' : canHold ? 'Hold this order as Table 4' : 'Resume Table 4'} change={prompt.change}
      busy={prompt.busy} submit={prompt.submit} action="Review request"/>
    {prompt.error && <p role="alert">{prompt.error}</p>}
    {canHold && <Holding order={order} holds={holds}/>}
    {order.unavailable && <p>Remove archived items before holding this order.</p>}
    {order.menu.data.cartRecovery && <button className="secondary cart-history" type="button"
      aria-label="Open carts" onClick={() => {
        prompt.change('')
        prompt.openCarts({ action: 'list' })
      }}>
      <History size={19}/><span>Open carts<small>Recover an interrupted order</small></span>
      <ChevronRight size={17}/>
    </button>}
    <button className="secondary" onClick={lookup}><History size={18}/> Cancellations</button>
    <h3>Saved orders ({entries.length})</h3>
    {!!entries.length && !canResume && <p>Finish or put aside the current order before resuming another.</p>}
    {!entries.length && <p>Hold an unpaid order to serve another customer and return to it later.</p>}
    <ul>{entries.map(item => <Entry key={item.operationId} item={item} holds={holds} order={order}/>)}</ul>
  </fieldset>
}

function RetryHold({ holds }: { holds: Holds }) {
  const { label, service, items } = holds.pending!
  const count = items.reduce((total, item) => total + item.quantity, 0)
  return <Modal title="Check held order">
    <div className="hold-review">
      <h3>{label}</h3>
      <span>{service} · {count} {count === 1 ? 'item' : 'items'}</span>
    </div>
    <p role="alert">We couldn’t confirm the hold. Retry the same order before serving another customer.</p>
    <button className="primary" disabled={holds.busy} onClick={holds.confirm}>
      {holds.busy ? 'Checking…' : 'Retry hold'}
    </button>
  </Modal>
}

export function HeldManager({ order, enabled, close }: Props & { close: () => void }) {
  const [lookup, findNotice] = useState<string>()
  const holds = useHolds(order, close, findNotice)
  const [restored] = useState(pendingCancellation)
  const [cartBusy, setCartBusy] = useState(false)
  const { carts, openCarts } = holds.prompt
  if (holds.pending) return <RetryHold holds={holds}/>
  if (lookup !== undefined) return <Cancellations initial={lookup} close={close}/>
  if (restored || holds.selected?.action === 'discard') {
    return <Cancellation restored={restored} held={holds.selected?.held} order={order} close={close} back={() => holds.manual()}/>
  }
  if (holds.selected?.action === 'ticket') {
    return <KitchenPreview operationId={holds.selected.held.operationId} close={close}/>
  }
  if (carts) return <Modal title="Held orders" close={cartBusy ? undefined : close}>
    <button className="secondary" disabled={cartBusy} onClick={() => openCarts(undefined)}>Back to held orders</button>
    <OpenCarts key={carts.action + ':' + carts.code} order={order} close={close} request={carts} onBusy={setCartBusy}/>
  </Modal>
  return <Modal title="Held orders" close={holds.busy ? undefined : close}>
    {holds.selected ? <Review holds={holds} order={order}/> :
      <Inbox lookup={() => { holds.prompt.change(''); findNotice('') }} order={order} holds={holds} enabled={enabled}/>}
    {holds.error && <p role="alert">{holds.error}</p>}
  </Modal>
}

export function HeldOrders(props: Props) {
  const [show, open] = useComposer(props.receive ? 'hold' : undefined)
  // Only the cart instance handles recovery, even on a narrow screen.
  const [restore, recover] = useState(() => props.receive && !!(pendingHold() || pendingCancellation()))
  const ready = props.order.payment === 'editing' && !props.order.receipt && !props.order.stockBusy
  function close() {
    recover(false)
    open(false)
  }
  return <>
    <button aria-label="Held orders" className="secondary hold-button" disabled={props.order.stockBusy} onClick={() => open(true)}>
      <Bookmark size={17}/><span>Held orders</span>
    </button>
    {ready && (show || restore) && <HeldManager {...props} close={close}/>}
  </>
}
