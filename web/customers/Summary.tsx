import { useState } from 'react'
import { CircleCheck, History, Link2, PenLine, ShieldCheck } from 'lucide-react'
import { VerifyButton } from './Availability'
import type { CustomerDraft, CustomerOrder } from '../../shared/customers'
import { states } from '../../shared/siteOptions'
import { businessDate, lineAmount, money, receiptNumber, time } from '../format'
import { selection, type CustomerSummary, type Page, type PanelProps } from './types'

function Billing({ business }: { business: NonNullable<CustomerDraft['business']> }) {
  return <div className="customer-billing">
    <strong>{business.name}</strong>
    <p>{business.address} · {states[business.state]} {business.pin}</p>
    {business.gstin && <p>GSTIN {business.gstin}</p>}
  </div>
}

type DetailsProps = { profile: CustomerDraft; verified?: string; privateView?: boolean }

export function Details({ profile, verified, privateView }: DetailsProps) {
  return <section className="customer-details">
    <h3>{privateView ? profile.name : Array.from(profile.name)[0] + '…'}</h3>
    <div className="customer-line">{privateView ? profile.phone : '•••• ' + profile.phone.slice(-4)}
      {verified && <span className="customer-proof"><CircleCheck size={15}/>Phone verified</span>}</div>
    {privateView && profile.email && <p>{profile.email}</p>}
    {privateView && profile.birthday && <p>Birthday · {profile.birthday} (MM-DD)</p>}
    {privateView && profile.anniversary && <p>Anniversary · {profile.anniversary} (MM-DD)</p>}
    {privateView && profile.business && <Billing business={profile.business}/>}
    <p>Order contact {profile.contact ? 'on' : 'off'} · Marketing {profile.campaign ? 'on' : 'off'}</p>
  </section>
}

export function LinkOrder({ customer, select }: Pick<PanelProps, 'select'> & { customer: CustomerSummary }) {
  const [allowed, set] = useState(false)
  return <div className="customer-choices workspace-stack">
    <label className="customer-option"><input type="checkbox" checked={allowed}
      onChange={event => set(event.target.checked)}/>Permission to link this order to the customer’s history</label>
    <button className="primary" disabled={!allowed} onClick={() => select(selection(customer))}>
      <Link2 size={18}/>Link to order
    </button>
  </div>
}

type SummaryProps = { customer: CustomerSummary; go: (page: Page) => void }

export function Summary({ customer, go }: SummaryProps) {
  return <>
    <Details profile={customer.profile} verified={customer.verifiedAt}/>
    <div className="customer-pair">
      <button className="secondary" onClick={() => go('edit')}><PenLine size={17}/>Edit customer</button>
      <button className="secondary" onClick={() => go('permissions')}><ShieldCheck size={18}/>Permissions</button>
      <VerifyButton open={() => go('verify')}/>
      <button className="secondary" onClick={() => go('history')}><History size={18}/>Order history</button>
    </div>
  </>
}

export function HistoryList({ customer, orders }: { customer: CustomerSummary; orders: CustomerOrder[] }) {
  return <>
    <div><h3>Order history</h3><p>{selection(customer).display} · Paid orders only</p></div>
    {!orders.length && <p className="workspace-status">No linked orders yet.</p>}
    {orders.map(order => <section key={order.number} className="customer-details">
      <div className="customer-line">
        <strong>Receipt {receiptNumber(order.number)} · {order.service}</strong><strong>{money(order.total)}</strong>
      </div>
      <p>{businessDate(order.createdAt)} · {time(order.createdAt)} IST</p>
      {order.lines.map((line, i) => <div key={i} className="customer-line">
        <span>{line.quantity} × {line.name}</span><span>{money(lineAmount(line))}</span></div>)}
    </section>)}
  </>
}
