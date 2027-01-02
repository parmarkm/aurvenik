import { useState } from 'react'
import type { BillingView, BillOrder } from '../../shared/billing'
import { inr } from '../rupee'
import { Buyer } from './Buyer'
import { Input, Select } from './fields'
import { Lines } from './Lines'
import { TermSummary } from './Settings'
import type { Draft } from './navigation'

const channels = {
  'dine-in': 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery', phone: 'Phone', zomato: 'Zomato', swiggy: 'Swiggy',
}

type Props = { view: BillingView; intent: Draft }
function useChoices({ view, intent }: Props) {
  const sites = view.sites.filter(site => !view.outletId || site.id === view.outletId)
  const [siteId, choose] = useState(sites.length === 1 ? sites[0].id : '')
  const site = sites.find(s => s.id === siteId)
  const [market, setMarket] = useState<BillOrder['market']>(view.receipt?.membership ? 'retail' : intent.market ?? 'retail')
  const service = view.receipt?.service
  const wholesale = market === 'wholesale'
  const [channel, setChannel] = useState<BillOrder['channel']>(
    service === 'Dine in' ? 'dine-in' : !service && wholesale ? 'delivery' : 'takeaway')
  const [credit, setCredit] = useState(!service && wholesale)
  return { sites, site, siteId, choose, market, setMarket, wholesale, channel, setChannel, credit, setCredit }
}

function Choices({ state, receipt }: { state: ReturnType<typeof useChoices>; receipt: BillingView['receipt'] }) {
  const sites = state.sites.map(site => [site.id, site.code + ' · ' + site.location])
  return <div className="billing-grid">
    <Select label="Selling site" name="siteId" value={state.siteId} onChange={e => state.choose(e.target.value)}
      options={Object.fromEntries([['', 'Select site'], ...sites])}/>
    <Select label="Market" name="market" value={state.market}
      onChange={e => state.setMarket(e.target.value as BillOrder['market'])}
      options={receipt?.membership ? { retail: 'Retail' } : { retail: 'Retail', wholesale: 'Wholesale' }}/>
    <Select label="Order channel" name="channel" value={state.channel}
      onChange={e => state.setChannel(e.target.value as BillOrder['channel'])} options={receipt ? { [state.channel]: channels[state.channel] } : channels}/>
    <Select label="Payment terms" name="settlement" value={state.credit ? 'credit' : 'cash'}
      onChange={e => state.setCredit(e.target.value === 'credit')}
      options={receipt ? { cash: 'Already paid' } : { cash: 'Cash', credit: 'On credit' }}/>
  </div>
}

export function Sale(props: Props) {
  const { view, intent } = props
  const state = useChoices(props)
  const { site, channel, credit, wholesale } = state
  const preorder = intent.action === 'preorder'
  return <>
    {view.receipt && <p className="workspace-status">Receipt #{view.receipt.number} · {inr(view.receipt.total)} paid.
      Billing keeps the recorded quantity, discount, paid total and stock movement.</p>}
    <Choices state={state} receipt={view.receipt}/>
    {!state.sites.length && <p role="alert">Record the selling site first.</p>}
    {preorder && <Input label="Ready at (IST)" name="readyAt" type="datetime-local" min={view.today + 'T00:00'}/>}
    {(preorder || credit) && view.policy && <TermSummary terms={view.policy.terms}/>}
    <Buyer required={preorder || credit || wholesale}/>
    {site && <Lines {...props} {...{ site, channel, wholesale }}/>}
  </>
}
