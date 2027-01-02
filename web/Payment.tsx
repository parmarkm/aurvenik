import { SaleReadinessDialog } from './SaleReadinessDialog'
import { SandboxPaymentPanel } from './upiSandbox/PaymentPanel'
import { useState } from 'react'
import { Invoice } from './branding/Invoice'
import { PrintActions } from './branding/PrintActions'
import { RotateCw } from 'lucide-react'
import { TenderControls } from './tender/Controls'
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
  if (order.reviewed?.member && order.reviewed.member.quoteRef !== order.member?.charge?.quoteRef) {
    return <Modal title="Review membership" close={close}>
      <p role="alert">The discount expired or changed. Check any payment received and review the order again.</p>
      <button className="primary" onClick={close}>Back to basket</button>
    </Modal>
  }
  return <Modal title="Payment" close={close}>
    {(order.resumed || order.cartCommand) && <p>Payment review is reserved for up to 90 seconds. Only this window should collect payment.</p>}
    <CustomerCaption operationId={order.operationId}/>
    <Breakdown lines={order.lines} total={order.amount}/>
    <TenderControls order={order.reviewed ?? order.draft} amount={order.amount} choice={order.paymentChoice}
      saving={false} pay={order.pay} close={close} startSandbox={order.startSandbox} invalidate={order.member?.invalidate}/>
  </Modal>
}

function StaleOrder({ order, close }: DialogProps) {
  return <Modal title="Review menu prices">
    <p>Prices could not be confirmed. This sale was not recorded. Refresh the menu and check the order and amount before confirming again.
      If you already received a payment, reconcile it first.</p>
    {order.menu.failed && <p role="alert">Could not refresh the menu. Please try again.</p>}
    <button className="primary" disabled={order.menu.loading} onClick={async () => {
      if (await order.menu.refresh()) close()
    }}>Refresh and review</button>
  </Modal>
}

function StockRejected({ order, close }: DialogProps) {
  if (order.memberIssue) return <Modal title="Review membership" close={close}>
    <p role="alert">{order.stockIssue}</p>
    <p>No sale was recorded. Check any payment received and review the discount before charging again.</p>
    <button className="primary" onClick={close}>Back to basket</button>
  </Modal>
  if (order.customerIssue) return <Modal title="Review customer" close={close}>
    <p>{order.stockIssue}</p>
    <p>No sale was recorded. Select the customer again or continue as a walk-in. Check any payment already received.</p>
    <button className="primary" onClick={close}>Review order</button>
  </Modal>
  const materials = /^(Insufficient |Set the recipe yield)/.test(order.stockIssue ?? '')
  const billing = /POS billing|^Split taxable|clearing account/.test(order.stockIssue ?? '')
  const amount = /^Payment (?:amounts|method)/.test(order.stockIssue ?? '')
  const title = billing ? 'Check POS billing' : amount ? 'Review payment' : materials ? 'Check recipe and stock' : 'Check outlet stock'
  return <Modal title={title} close={close}>
    <p>{order.stockIssue || 'Review the available quantity before trying again.'}</p>
    <p>No sale was recorded. Check any payment already received before retrying.</p>
    <button className="primary" onClick={close}>Review order</button>
  </Modal>
}

export function CheckoutDialogs({ order, close }: DialogProps) {
  if (order.sandbox?.shown) return <SandboxPaymentPanel payment={order.sandbox} close={close}/>
  if (order.receipt) return <Receipt sale={order.receipt} paid close={close}/>
  switch (order.payment) {
    case 'checking': return <SaleReadinessDialog order={order} close={close}/>
    case 'unavailable': return <Modal title="Payment unavailable" close={close}>
      <p>Another window may be collecting payment or the reservation ended. Check the order and any payment received before trying again.</p>
    </Modal>
    case 'stale': return <StaleOrder order={order} close={close}/>
    case 'editing': return null
    case 'sending': return <Modal title="Checking payment">
      <p role="status">Waiting for the receipt. Do not collect payment again.</p>
    </Modal>
    case 'retry': return <Modal title="Check payment status">
      <p>We couldn't confirm that the sale was saved. Retry the same checkout to recover the receipt.
        Do not collect payment again.</p>
      <button className="primary" onClick={() => order.pay()}><RotateCw size={18}/> Retry checkout</button>
    </Modal>
    case 'stock-rejected': return <StockRejected order={order} close={close}/>
    case 'rejected': return <Modal title="Checkout rejected" close={close}>
      {order.stockIssue && <p role="alert">{order.stockIssue}</p>}
      <p>Check today’s sales and reconcile any payment received before trying again.</p>
      <button className="primary" onClick={close}>Dismiss</button>
    </Modal>
    default: return <Confirm order={order} close={close}/>
  }
}
