import { ArrowRight } from 'lucide-react'
import type { TenderChoice } from '../shared/tenderPrompt'
import type { CounterPrompt } from '../shared/counterPrompt'
import { Breakdown } from './branding/ThermalReceipt'
import { HeldManager } from './holds/HeldOrders'
import { Modal } from './Modal'
import type { Order } from './order'

type Props = { order: Order; close: () => void }
export type Panel = Exclude<CounterPrompt['action'], 'scan'>

export function canClear(order: Order) {
  return !!order.count && !order.stockBusy && !order.heldStock && order.payment === 'editing'
}

export function ClearReview({ order, close }: Props) {
  return <Modal title="Clear this order?" close={close}>
    <p>All items will be removed from the current order.</p>
    <div className="actions">
      <button className="secondary" onClick={close}>Cancel</button>
      <button className="primary" disabled={!canClear(order)} onClick={() => { order.clear(); close() }}>Clear order</button>
    </div>
  </Modal>
}

export function ReturnReview({ order, close }: Props) {
  return <Modal title="Return to held orders?" close={close}>
    <p><b>{order.resumed?.label}</b></p>
    <p>The last confirmed order will stay saved. Unconfirmed changes will be lost.</p>
    <div className="actions">
      <button className="secondary" onClick={close}>Cancel</button>
      <button className="primary" disabled={!order.resumed || order.stockBusy} onClick={() => {
        order.release()
        close()
      }}>Return original</button>
    </div>
  </Modal>
}

export function Charge({ order, close, choice }: Omit<Props, 'close'> & { close?: () => void; choice?: TenderChoice }) {
  const disabled = !order.count || order.unavailable || order.checkoutBlocked || order.payment !== 'editing'
  return <button className="primary charge" disabled={disabled} onClick={() => {
    close?.()
    void order.confirm(choice)
  }}>Charge<ArrowRight size={20}/></button>
}

function Summary({ order, close, cash, choice }: Props & { cash: boolean; choice?: TenderChoice }) {
  const title = choice ? 'Review payment' : cash ? 'Review cash checkout' : 'Current order'
  return <Modal title={title} close={close}>
    <p>{order.resumed && <b>{order.resumed.label} · </b>}{order.service}</p>
    {order.member?.blocked ? <p role="alert">Review membership or select Non-member before charging.</p> :
      order.count ? <Breakdown lines={order.lines} total={order.amount}/> : <p>Your order is empty.</p>}
    {order.unavailable && <p role="alert">Remove unavailable items before charging.</p>}
    {cash && !!order.count && <p>Charge checks current prices. Confirm only after receiving payment.</p>}
    <div className="actions">
      <button className="secondary" onClick={close}>{cash ? 'Cancel' : 'Done'}</button>
      {cash && <Charge order={order} close={close} choice={choice}/>}
    </div>
  </Modal>
}

export function CounterReview({ panel, choice, ...props }: Props & { panel: Panel; choice?: TenderChoice }) {
  if (panel === 'clear') return <ClearReview {...props}/>
  if (panel === 'return') return <ReturnReview {...props}/>
  if (panel === 'list') return <HeldManager {...props} enabled/>
  return <Summary {...props} cash={panel === 'cash'} choice={choice}/>
}
