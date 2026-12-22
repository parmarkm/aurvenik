import { useState } from 'react'
import { Invoice } from './branding/Invoice'
import { PrintActions } from './branding/PrintActions'
import { Banknote, LoaderCircle, RotateCw } from 'lucide-react'
import type { Sale } from '../shared/contracts'
import type { Order } from './order'
import { Modal, type Close } from './Modal'
import { receiptNumber } from './format'
import { Breakdown, ThermalReceipt } from './branding/ThermalReceipt'
import { CustomerCaption } from './customerOrder'
import './print.css'

type ReceiptProps = { sale: Sale; close: Close; paid?: boolean; invoice?: boolean }

export function Receipt({sale, close, paid, invoice = false}: ReceiptProps) {
  const [a4, select] = useState(invoice)
  const name = a4 ? 'Invoice ' : 'Receipt '
  const title = paid ? 'Payment complete' : name + receiptNumber(sale.number)
  return <Modal title={title} close={close}>
    {a4 ? <Invoice sale={sale}/> : <ThermalReceipt sale={sale}/>}
    <PrintActions invoice={a4} toggle={() => select(!a4)} close={close} paid={paid}/>
  </Modal>
}

type DialogProps = { order: Order; close: Close }

function Confirm({ order, close }: DialogProps) {
  const saving = order.payment === 'sending'
  return <Modal title="Cash payment" close={saving ? undefined : close}>
    {(order.resumed || order.cartCommand) && <p>Cash review is reserved for up to 90 seconds. Only this window should collect payment.</p>}
    <p>Confirm the cash received for this {order.service.toLowerCase()} order.</p>
    <CustomerCaption operationId={order.operationId}/>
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

function StockRejected({ order, close }: DialogProps) {
  if (order.customerIssue) return <Modal title="Review customer" close={close}>
    <p>{order.stockIssue}</p>
    <p>No sale was recorded. Select the customer again or continue as a walk-in. Check any cash already received.</p>
    <button className="primary" onClick={close}>Review order</button>
  </Modal>
  const materials = /^(Insufficient |Set the recipe yield)/.test(order.stockIssue ?? '')
  const billing = /POS billing|^Split taxable/.test(order.stockIssue ?? '')
  const title = billing ? 'Check POS billing' : materials ? 'Check recipe and stock' : 'Check outlet stock'
  return <Modal title={title} close={close}>
    <p>{order.stockIssue || 'Review the available quantity before trying again.'}</p>
    <p>No sale was recorded. Check any cash already received before retrying.</p>
    <button className="primary" onClick={close}>Review order</button>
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
    case 'stock-rejected': return <StockRejected order={order} close={close}/>
    case 'rejected': return <Modal title="Checkout rejected" close={close}>
      {order.stockIssue && <p role="alert">{order.stockIssue}</p>}
      <p>Check today’s sales and reconcile any cash received before trying again.</p>
      <button className="primary" onClick={close}>Dismiss</button>
    </Modal>
    default: return <Confirm order={order} close={close}/>
  }
}
