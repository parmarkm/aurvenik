import { useLayoutEffect, useRef } from 'react'
import type { Order } from './order'
import { Modal, type Close } from './Modal'
import { Breakdown } from './branding/ThermalReceipt'

type Props = { order: Order; close: Close }

export function SaleReadinessDialog({ order, close }: Props) {
  const view = order.review
  const ready = view?.status === 'ready' && !order.checkoutBlocked
  const focus = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (view) focus.current?.focus() }, [view])
  const title = !view ? 'Checking prices' : ready ? 'Ready for payment' : 'Payment paused'
  return <Modal title={title} close={view ? close : undefined}>
    <div tabIndex={-1} ref={focus}>
      {!view && <p role="status">Checking the menu, recipe clearance and stock…</p>}
      {ready && <p role="status">This order passed the check. Select Charge to review the payment.</p>}
      {view && !ready && <div role="alert">
        {view.issues.length ? view.issues.map(({ productId, message }, index) =>
          <p key={(productId ?? 'order') + index}>{message}</p>) :
          <p>The order could not be checked. Please try again before collecting payment.</p>}
      </div>}
    </div>
    {order.member?.blocked ? <p role="alert">Review membership again before collecting payment.</p> :
      <Breakdown lines={order.lines} total={order.amount}/>}
    {view && <div className="actions">
      <button className="secondary" onClick={close}>Back to basket</button>
      {!order.member?.blocked && (ready ? <button className="primary" onClick={() => order.confirm()}>Charge</button> :
        <button className="primary" onClick={order.inspect}>Check again</button>)}
    </div>}
  </Modal>
}
