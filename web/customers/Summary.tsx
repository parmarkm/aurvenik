import { CircleCheck, History, PenLine, ShieldCheck, Smartphone } from 'lucide-react'
import type { Customer, CustomerDraft, CustomerOrder } from '../../shared/customers'
import { states } from '../../shared/siteOptions'
import { businessDate, money, receiptNumber, time } from '../format'
import type { Page } from './types'

function Billing({ business }: { business: NonNullable<CustomerDraft['business']> }) {
  return <div className="customer-billing">
    <strong>{business.name}</strong>
    <p>{business.address} · {states[business.state]} {business.pin}</p>
    {business.gstin && <p>GSTIN {business.gstin}</p>}
  </div>
}

export function Details({ profile, verified }: { profile: CustomerDraft; verified?: string }) {
  return <section className="customer-details">
    <h3>{profile.name}</h3>
    <div className="customer-line">{profile.phone}
      {verified && <span className="customer-proof"><CircleCheck size={15}/>Phone verified</span>}</div>
    {profile.email && <p>{profile.email}</p>}
    {profile.birthday && <p>Birthday · {profile.birthday} (MM-DD)</p>}
    {profile.anniversary && <p>Anniversary · {profile.anniversary} (MM-DD)</p>}
    {profile.business && <Billing business={profile.business}/>}
    <p>Order contact {profile.contact ? 'on' : 'off'} · Marketing {profile.campaign ? 'on' : 'off'}</p>
  </section>
}

type SummaryProps = { customer: Customer; go: (page: Page) => void }

export function Summary({ customer, go }: SummaryProps) {
  return <>
    <Details profile={customer.profile} verified={customer.verifiedAt}/>
    <div className="customer-pair">
      <button className="secondary" onClick={() => go('edit')}><PenLine size={17}/>Edit customer</button>
      <button className="secondary" onClick={() => go('permissions')}><ShieldCheck size={18}/>Permissions</button>
      <button className="secondary" onClick={() => go('verify')}><Smartphone size={18}/>Verify phone</button>
      <button className="secondary" onClick={() => go('history')}><History size={18}/>Order history</button>
    </div>
  </>
}

export function HistoryList({ customer, orders }: { customer: Customer; orders: CustomerOrder[] }) {
  return <>
    <div><h3>Order history</h3><p>{customer.profile.name} · Paid orders only</p></div>
    {!orders.length && <p className="workspace-status">No linked orders yet.</p>}
    {orders.map(order => <section key={order.number} className="customer-details">
      <div className="customer-line">
        <strong>Receipt {receiptNumber(order.number)} · {order.service}</strong><strong>{money(order.total)}</strong>
      </div>
      <p>{businessDate(order.createdAt)} · {time(order.createdAt)} IST</p>
      {order.lines.map((line, i) => <div key={i} className="customer-line">
        <span>{line.quantity} × {line.name}</span><span>{money(line.quantity * line.price)}</span></div>)}
    </section>)}
  </>
}
