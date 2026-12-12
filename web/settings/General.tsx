import { Clock3, IndianRupee, ShoppingBag, Utensils } from 'lucide-react'
import type { Settings } from '../../shared/settings'

type Props = { value: Settings['general']; change: (next: Settings['general']) => void }

function OrderDefaults({value, change}: Props) {
  return <div className="order-defaults">
    <h3>Default order type</h3>
    <p>Applies to new orders. Your current basket stays as it is.</p>
    <div role="group" aria-label="Default order type">
      {([['Dine in', Utensils], ['Takeaway', ShoppingBag]] as const).map(([name, Icon]) =>
        <button key={name} type="button" aria-pressed={value.defaultService === name}
          onClick={() => change({ ...value, defaultService: name })}>
          <Icon size={18}/>{name}
        </button>)}
    </div>
  </div>
}

export function General({value, change}: Props) {
  return <>
    <div><h2>Business details</h2><p>These details appear on new receipts.</p></div>
    <div className="business-fields">
      <label>Business name
        <input value={value.businessName} required maxLength={80} autoComplete="organization"
          onChange={e => change({ ...value, businessName: e.target.value })}/>
      </label>
      <label>Phone number
        <input value={value.phone} placeholder="Optional" maxLength={32} type="tel" autoComplete="tel"
          onChange={e => change({ ...value, phone: e.target.value })}/>
      </label>
    </div>
    <label>Business address
      <textarea value={value.address} placeholder="Optional" maxLength={180} rows={2}
        onChange={e => change({ ...value, address: e.target.value })}/>
    </label>
    <OrderDefaults value={value} change={change}/>
    <div className="locale-details">
      <span><IndianRupee/> Indian rupee (INR)</span>
      <span><Clock3/> India Standard Time (UTC+05:30)</span>
    </div>
  </>
}
