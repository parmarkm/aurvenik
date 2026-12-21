import { useState, type FormEvent } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { lookupSchema, privacyNotice, type CustomerView } from '../../shared/customers'
import type { Busy, PrivatePage as Page } from './types'
import { useAction } from './useAction'

type Props = Busy & {
  phone: string
  action: Page
  open: (view: CustomerView) => void
  add: (phone: string) => void
}

const titles: Partial<Record<Page, string>> = {
  permissions: 'Review permissions', history: 'Order history', verify: 'Verify phone',
  edit: 'Edit customer', erase: 'Review erasure', link: 'Link to this order',
}

function useLookup(props: Props) {
  const [phone, setPhone] = useState(props.phone)
  const [consent, allow] = useState(false)
  const [missing, setMissing] = useState(false)
  const { run, error, setError } = useAction<CustomerView>(props, false)
  function change(value: string) {
    setPhone(value)
    setMissing(false)
    setError('')
    allow(false)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    const query = lookupSchema.safeParse({ phone, consent })
    if (!query.success) return setError(query.error.issues[0].message)
    run('/api/customers/lookup', { ...query.data, ...privacyNotice }, view => view.customer ? props.open(view) : setMissing(true))
  }
  return { phone, change, missing, error, submit, consent, allow }
}

export function Lookup(props: Props) {
  const form = useLookup(props)
  return <form autoComplete="off" className="workspace-stack" onSubmit={form.submit}>
    <div><h3>{titles[props.action] ?? 'Find customer'}</h3>
      <p>Ask for permission before searching by exact phone number.</p></div>
    <label className="workspace-label">Phone number
      <input data-start autoFocus={props.action === 'verify'} className="workspace-control" type="tel" placeholder="10 digits or +country code"
        value={form.phone} maxLength={48} disabled={props.busy} onChange={e => form.change(e.target.value)}/>
    </label>
    <label className="customer-option"><input type="checkbox" checked={form.consent} disabled={props.busy}
      onChange={e => form.allow(e.target.checked)}/>Permission to look up this customer</label>
    {form.error && <p role="alert" className="workspace-error">{form.error}</p>}
    {form.missing && <p role="status" className="workspace-status">No customer found with this number.</p>}
    <div className="customer-pair">
      <button className="primary" disabled={!form.consent || !form.phone || props.busy}>
        <Search size={17}/>{props.busy ? 'Finding…' : 'Find customer'}</button>
      <button type="button" className="secondary" disabled={props.busy} onClick={() => props.add(form.phone)}>
        <UserPlus size={18}/>Add customer</button>
    </div>
  </form>
}
