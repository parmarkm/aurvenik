import type { BillDocument } from '../../shared/billing'
import { defaultBranding } from '../../shared/branding'
import { states } from '../../shared/siteOptions'
import { logoUrl } from '../branding/logos'
import { businessDate } from '../format'

export const titles = { invoice: 'Tax invoice', supply: 'Bill of supply', credit: 'Credit note', debit: 'Debit note' }
const channels = {
  'dine-in': 'Dine in', takeaway: 'Takeaway', delivery: 'Delivery', phone: 'Phone', zomato: 'Zomato', swiggy: 'Swiggy',
}

export function location(code: string) {
  return states[code] + ' (' + code + ')'
}

function Issuer({ bill }: { bill: BillDocument }) {
  const { site, registration } = bill.result
  return <div>
    <strong>{bill.legalName}</strong>
    {bill.tradingName && <span>{bill.tradingName}</span>}
    <span>{site.code} · {site.location}</span>
    <span>{location(site.stateCode)}</span>
    {bill.counter && <span>{bill.counter.supplierAddress}</span>}
    <span>GSTIN {registration.gstin}</span>
    {bill.counter?.fssai && <span>FSSAI {bill.counter.fssai}</span>}
    {bill.info.phone && <span>{bill.info.phone}</span>}
  </div>
}

function Buyer({ order }: Pick<BillDocument, 'order'>) {
  const { buyer } = order
  return <div>
    <span>Bill to</span>
    {buyer ? <>
      <strong>{buyer.name}</strong>
      <span>{buyer.address}</span>
      <span>{location(buyer.state)} · {buyer.pin}</span>
      <span>{buyer.gstin ? 'GSTIN ' + buyer.gstin : 'Unregistered buyer'}</span>
    </> : <strong>Walk-in customer</strong>}
  </div>
}

function Reference({ bill }: { bill: BillDocument }) {
  const { order } = bill
  const market = order.market === 'wholesale' ? 'Wholesale' : 'Retail'
  return <div className="fiscal-reference">
    <b>{market} · {channels[order.channel]}</b>
    {order.receipt && <span>Receipt #{order.receipt}</span>}
    {bill.facts.shipFrom && <span>Dispatch from {location(bill.facts.shipFrom)}</span>}
    {bill.original && <span>Original {bill.original}
      {bill.originalDate && ' · ' + businessDate(bill.originalDate)} · Line {bill.sourceLine}</span>}
    {bill.reason && <span>{bill.reason}</span>}
  </div>
}

export function Header({ bill, thermal, preview }: { bill: BillDocument; thermal: boolean; preview: boolean }) {
  const brand = bill.info.branding ?? defaultBranding
  const logo = thermal ? brand.secondaryLogo : brand.primaryLogo
  return <header>
    <div className="fiscal-heading">
      {logo !== 'none' && <img src={logoUrl(logo)} alt={thermal ? 'Secondary logo' : 'Primary logo'}/>}
      <div>
        <small>{preview ? 'Practice draft · Approval pending' : 'Practice only'}</small>
        <h3>{titles[bill.kind]}</h3>
        <b>{bill.number}</b> · {businessDate(bill.date)}
      </div>
    </div>
    <div className="fiscal-parties">
      <Issuer bill={bill}/>
      <Buyer order={bill.order}/>
    </div>
    <Reference bill={bill}/>
  </header>
}
