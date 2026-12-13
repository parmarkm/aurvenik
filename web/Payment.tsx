import { Banknote, CircleCheck, LoaderCircle, Printer, RotateCw } from 'lucide-react'
import type { Sale, SaleLine } from '../shared/contracts'
import type { Order } from './order'
import { Modal, type Close } from './Modal'
import { money, time, receiptNumber } from './format'
import { ReceiptHeader, ReceiptFooter } from './ReceiptBrand'
import './print.css'

function Breakdown({ lines, total }: { lines: SaleLine[]; total: number }) {
  return <div className="breakdown">
    {lines.map(line =>
      <div key={line.productId}>
        <span>{line.quantity} × {line.name}
          {line.quantity > 1 && <small className="unit-price">{money(line.price)} each</small>}
        </span>
        <b>{money(line.quantity * line.price)}</b>
      </div>)}
    <div className="receipt-total"><b>Total</b><strong>{money(total)}</strong></div>
  </div>
}

type ReceiptProps = { sale: Sale; close: Close; paid?: boolean }

export function Receipt({sale, close, paid}: ReceiptProps) {
  const id = receiptNumber(sale.number)
  return <Modal title={paid ? 'Payment complete' : 'Receipt ' + id} close={close}>
    <div className="receipt receipt-slip" data-print-ticket>
      <ReceiptHeader info={sale.receiptInfo}/>
      <p>Demo receipt {id} · {sale.service}</p>
      <p>{sale.createdAt && new Date(sale.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
      })} · {time(sale.createdAt)} IST</p>
      <Breakdown lines={sale.lines} total={sale.total}/>
      <div className="payment-status"><CircleCheck size={17}/> Paid in cash</div>
      <ReceiptFooter info={sale.receiptInfo}/>
    </div>
    <div className="actions receipt-actions">
      <button className="secondary" onClick={() => window.print()}><Printer size={18}/>Print receipt</button>
      <button className="primary" onClick={close}>{paid ? 'New order' : 'Done'}</button>
    </div>
  </Modal>
}

type DialogProps = { order: Order; close: Close }

function Confirm({ order, close }: DialogProps) {
  const saving = order.payment === 'sending'
  return <Modal title="Cash payment" close={saving ? undefined : close}>
    {order.resumed && <p>Cash review is reserved for up to 90 seconds. Only this window should collect payment.</p>}
    <p>Confirm the cash received for this {order.service.toLowerCase()} order.</p>
    <Breakdown lines={order.lines} total={order.amount}/>
    <div className="actions">
      <button disabled={saving} className="secondary" onClick={close}>Cancel</button>
      <button className="primary" disabled={saving} onClick={order.pay}>
        {saving ? <><LoaderCircle className="animate-spin"/>Saving…</> : <><Banknote/>Confirm cash</>}
      </button>
    </div>
  </Modal>
}

function StaleOrder({ order, close }: DialogProps) {
  return <Modal title="Review menu prices">
    <p>Prices could not be confirmed. This sale was not recorded. Refresh the menu and check the order and amount before confirming again.
      If you already took cash, reconcile it first.</p>
    {order.menu.failed && <p role="alert">Could not refresh the menu. Please try again.</p>}
    <button className="primary" disabled={order.menu.loading} onClick={async () => {
      if (await order.menu.refresh()) close()
    }}>Refresh and review</button>
  </Modal>
}

export function CheckoutDialogs({ order, close }: DialogProps) {
  if (order.receipt) return <Receipt sale={order.receipt} paid close={close}/>
  switch (order.payment) {
    case 'checking': return <Modal title="Checking prices"><p role="status">Checking the latest menu…</p></Modal>
    case 'unavailable': return <Modal title="Payment unavailable" close={close}>
      <p>Another window may be collecting cash or the reservation ended. Check the order and any cash received before trying again.</p>
    </Modal>
    case 'stale': return <StaleOrder order={order} close={close}/>
    case 'editing': return null
    case 'retry': return <Modal title="Check payment status">
      <p>We couldn't confirm that the sale was saved. Retry the same checkout to recover the receipt.
        Do not collect cash again.</p>
      <button className="primary" onClick={order.pay}><RotateCw size={18}/> Retry checkout</button>
    </Modal>
    case 'rejected': return <Modal title="Checkout rejected" close={close}>
      <p>Check today’s sales and reconcile any cash received before trying again.</p>
      <button className="primary" onClick={close}>Dismiss</button>
    </Modal>
    default: return <Confirm order={order} close={close}/>
  }
}
