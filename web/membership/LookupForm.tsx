import { useState } from 'react'
import { Barcode, IdCard, QrCode, Smartphone } from 'lucide-react'
import { memberLookup } from '../../shared/membership'
import type { Lookup, MemberCheck } from './useMemberCheck'

const methods = [
  ['qr', 'Scan QR', QrCode], ['barcode', 'Barcode', Barcode],
  ['id', 'Member ID', IdCard], ['mobile', 'Mobile', Smartphone],
] as const

function Methods({ method, choose }: { method: Lookup['method']; choose: (method: Lookup['method']) => void }) {
  return <div className="member-methods" role="group" aria-label="Find by">
    {methods.map(([id, label, Icon]) =>
      <button key={id} type="button" aria-pressed={id === method} onClick={() => choose(id)}>
        <Icon size={18}/>{label}
      </button>)}
  </div>
}

function Notice({ agree }: { agree: (value: boolean) => void }) {
  return <>
    <p>Ask permission to check this adult’s membership and shared preferences for this order only. They can decline and pay the regular price.
      We record staff access and keep the check for up to five minutes. No marketing or sign-in.</p>
    <label className="member-consent">
      <input type="checkbox" onChange={event => agree(event.target.checked)}/>
      The member is 18 or older, is acting for themselves and gave permission after I explained this.
    </label>
  </>
}

type Input = { check: MemberCheck; method: Lookup['method']; choose: (method: Lookup['method']) => void }

function Entry({ check, method, choose }: Input) {
  const mobile = method === 'mobile'
  const scan = method === 'qr' || method === 'barcode'
  const label = mobile ? 'Verified mobile' : scan ? 'Scan the card with a keyboard reader' : 'Full member ID'
  return <fieldset disabled={check.view.busy}>
    <Methods method={method} choose={choose}/>
    <label>{label}
      <input key={method} name="identifier" type="text" inputMode={mobile ? 'tel' : 'text'} required maxLength={48}
        spellCheck={false} autoCorrect="off" autoComplete="off" autoFocus placeholder={mobile ? 'Indian mobile or + country code' : 'NUARK-…'}
        onChange={event => event.target.setCustomValidity('')}/>
    </label>
    <button className="primary">{check.view.busy ? 'Checking…' : 'Find member'}</button>
  </fieldset>
}

export function LookupForm({ check }: { check: MemberCheck }) {
  const [method, choose] = useState<Lookup['method']>('qr')
  const [agreed, agree] = useState(false)
  return <form autoComplete="off" onSubmit={event => {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('identifier') as HTMLInputElement
    if (!input || !agreed || check.view.busy) return
    const lookup = memberLookup.safeParse({ method, value: input.value })
    if (lookup.success) return void check.submit(lookup.data)
    input.setCustomValidity('Enter one full member ID or verified mobile using the selected method.')
    input.reportValidity()
  }}>
    <fieldset disabled={check.view.busy}><Notice agree={agree}/></fieldset>
    {agreed && <Entry check={check} method={method} choose={choose}/>}
  </form>
}
