import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { BillingView, BillOrder } from '../../shared/billing'
import { activityNames } from '../../shared/siteOptions'
import { inr } from '../rupee'
import { Input, Select, stateNames } from './fields'
import type { Draft } from './navigation'

type Inputs = { view: BillingView; intent: Draft; site: BillingView['sites'][number]; channel: BillOrder['channel']; wholesale: boolean }
type Line = Inputs & { n: number; remove?: () => void }

function Product({ view, n, intent }: Line) {
  const products = view.menu.products.filter(item => item.active)
  const original = view.receipt?.lines[n - 1]
  const asked = n === 1 && intent.product
  const selected = asked && products.find(p => p.name.toLowerCase() === asked.toLowerCase())
  const options = original ? { [original.productId]: original.name + ' · ' + inr(original.price) } :
    Object.fromEntries([['', 'Choose item'], ...products.map(p => [p.id, p.name + ' · ' + inr(p.price)])])
  return <>
    {asked && !selected && <p role="alert">Choose a matching active menu product.</p>}
    <Select label={'Product ' + n} name="productId" defaultValue={original?.productId || (selected && selected.id) || ''}
      options={options}/>
    <Input label={'Quantity ' + n} name="quantity" type="number" readOnly={!!original} min={1} max={99}
      defaultValue={original?.quantity ?? (n === 1 ? intent.quantity : null) ?? 1}/>
  </>
}

const handover = { handover: 'Handover' }, delivery = { delivery: 'Delivery' }
function Place({ channel, n, site, restaurant }: Line & { restaurant: boolean }) {
  const [movement, set] = useState('handover')
  const local = channel === 'dine-in' || channel === 'takeaway'
  const place = restaurant ? 'performance' : channel === 'phone' ? movement : local ? 'handover' : 'delivery'
  const options = restaurant ? { performance: 'Performance' }
    : channel === 'phone' ? { ...delivery, ...handover } : local ? handover : delivery
  return <>
    <Select label={'Place ' + n} name="place" value={place} options={options} onChange={e => set(e.target.value)}/>
    <Select key={site.id + place} label={'Place state ' + n} name="placeState"
      defaultValue={place === 'delivery' ? '' : site.stateCode}
      options={place === 'handover' ? { [site.stateCode]: stateNames[site.stateCode] } : stateNames}/>
  </>
}

function Fields(props: Line) {
  const { site, wholesale, view, n, remove } = props
  const [restaurant, set] = useState(false)
  const activities = site.activities.filter(name => wholesale ? name === 'wholesale' : name !== 'wholesale')
  const options = Object.fromEntries(activities.map(name => [name, activityNames[name]]))
  const preferred = restaurant ? 'cafe' : 'retail'
  return <fieldset className="billing-item">
    <legend>Item {n}</legend>
    <div className="billing-grid">
      <Product {...props}/>
      <Select name="supply" label={'Supply ' + n} value={restaurant ? 'restaurant' : 'goods'}
        options={{ goods: 'Goods', restaurant: 'Restaurant service' }} onChange={e => set(e.target.value === 'restaurant')}/>
      <Select key={site.id + preferred + wholesale} name="activity" label={'Activity ' + n}
        defaultValue={activities.includes(preferred) ? preferred : activities[0]}
        options={activities.length ? options : { '': 'Choose a site with this activity' }}/>
      <Select label={'Price basis ' + n} name="basis" options={view.receipt ? { inclusive: 'Inclusive' } :
        { inclusive: 'Inclusive', exclusive: 'Exclusive' }}/>
      <Input label={'Line discount ' + n + ' (₹)'} name="discount" inputMode="decimal" readOnly={!!view.receipt}
        defaultValue={(view.receipt?.lines[n - 1]?.discount ?? 0) / 100}/>
      <Place {...props} restaurant={restaurant}/>
    </div>
    {remove && <button type="button" className="workspace-disclosure" onClick={remove}>Remove item {n}</button>}
  </fieldset>
}

export function Lines(props: Inputs) {
  const { view, site } = props
  const [ids, set] = useState(() => view.receipt?.lines.map((_, i) => i) ?? [0])
  const counter = useRef(ids.length)
  return <section className="workspace-stack billing-section">
    <div>
      <h3>Sale items</h3>
      <p>Dispatch from {site.location} · {stateNames[site.stateCode]}. Enter where goods arrive or service takes place.</p>
    </div>
    {ids.map((id, i) => <Fields key={id} {...props} n={i + 1}
      remove={ids.length === 1 || view.receipt ? undefined : () => set(ids.filter(key => key !== id))}/>)}
    {!view.receipt && ids.length < 30 &&
      <button className="secondary" type="button" onClick={() => set([...ids, counter.current++])}><Plus size={16}/>Add item</button>}
  </section>
}
