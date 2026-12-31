import { useState } from 'react'
import { privacyNotice } from '../../shared/customers'
import { states } from '../../shared/siteOptions'
import type { BookingStatus, PickupDraft, PickupView } from '../../shared/preorders/counter'
import { money } from '../format'

type Change = PickupDraft['change']
type Selection = { kind: Change['kind']; status?: BookingStatus; loaves?: number }

function Identity({ address, pin, booking }: { address?: boolean; pin?: boolean; booking?: boolean }) {
  if (!booking && !address && !pin) return null
  return <>
    {booking && <>
      <label>Buyer name<input name="name" required maxLength={120}/></label>
      <label>Billing state<select name="state" required defaultValue="">
        <option value="">Choose state or union territory</option>
        {Object.entries(states).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select></label>
    </>}
    {(booking || address) && <label>Billing address{!address && ' (optional)'}
      <input name="address" required={address} maxLength={240}/></label>}
    {(booking || pin) && <label>Postal PIN{!pin && ' (optional)'}
      <input name="pin" inputMode="numeric" required={pin} pattern="[1-9][0-9]{5}" maxLength={6}/></label>}
    <label className="permission"><input type="checkbox" required name="consent"/>
      The adult buyer agreed to use these details for this booking and invoice · {privacyNotice.notice}</label>
  </>
}

function Items({ view, loaves }: { view: PickupView; loaves?: number }) {
  const matches = view.items.filter(row => /\bloaf\b/i.test(row.name))
  const [count, set] = useState(1)
  if (!view.items.length) return <p role="alert">Ask the Owner to check the approved outlet menu for finished stock.</p>
  return <>
    {Array.from({ length: count }, (_, i) => <div className="selection" key={i}>
      <label>Item {i + 1}<select required name="item" defaultValue={loaves && !i && matches.length === 1 ? matches[0].id : ''}>
        <option value="">Choose finished stock</option>
        {view.items.map(item => <option key={item.id} value={item.id}>{item.name} · {money(item.price)}</option>)}
      </select></label>
      <label>Quantity {i + 1}<input type="number" name="qty" min="1" max="99" required defaultValue={i ? 1 : loaves ?? 1}/></label>
    </div>)}
    <div className="actions">
      {count < Math.min(view.items.length, 30) && <button type="button" className="secondary" onClick={() => set(count + 1)}>Add item</button>}
      {count > 1 && <button type="button" className="secondary" onClick={() => set(count - 1)}>Remove last item</button>}
    </div>
  </>
}

export function Fields({ view, kind, status, loaves }: Selection & { view: PickupView }) {
  if (kind === 'cancel') return <label>Cancellation reason<input required name="reason" maxLength={200}/></label>
  if (kind === 'fulfil') return <Identity address={status?.needsAddress} pin={status?.needsPin}/>
  return <>
    <Items view={view} loaves={loaves}/>
    <label>Pickup date and time (IST)<input name="date" type="datetime-local" required/></label>
    <Identity booking address={view.address} pin={view.pin}/>
  </>
}

export function readChange(data: FormData, { kind, status }: Selection): Change {
  const get = (key: string) => String(data.get(key) ?? '').trim()
  if (kind === 'cancel') return { kind, reference: status!.reference, reason: get('reason') }
  const details = {
    address: get('address') || undefined, pin: get('pin') || undefined,
    consent: privacyNotice.notice,
  }
  if (kind === 'fulfil') return {
    kind, reference: status!.reference, completion: status!.needsAddress || status!.needsPin ? details : undefined,
  }
  const quantities = data.getAll('qty')
  return {
    kind, buyer: { ...details, name: get('name'), state: get('state') },
    readyAt: new Date(get('date') + '+05:30').toISOString(),
    items: data.getAll('item').map((id, i) => ({ productId: String(id), quantity: Number(quantities[i]) })),
  }
}
