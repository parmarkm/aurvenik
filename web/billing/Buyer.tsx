import { useState } from 'react'
import { privacyNotice } from '../../shared/customers'
import { Input, Select, stateNames } from './fields'

function Details() {
  const [consent, allow] = useState(false)
  return <>
    <p>Explain this in the buyer’s language. Use the supplied details only to fulfil this order and issue billing
      records. Retain required legal records. No customer profile or marketing permission is created.
      Contact the Owner for corrections, withdrawal, erasure or complaints.</p>
    <p>Fictional data only. For anyone under 18 or unsure, use anonymous walk-in.</p>
    <label className="billing-consent"><input type="checkbox" required name="consent" value={privacyNotice.notice}
      checked={consent} onChange={e => allow(e.target.checked)}/>
      I shared the notice with an adult acting for themselves and have permission to use these billing details
    </label>
    {consent && <div className="billing-grid">
      <Input label="Buyer name" name="buyerName" maxLength={120}/>
      <Input label="Billing address" name="address" maxLength={240}/>
      <Select label="Billing state" name="state" options={stateNames} defaultValue=""/>
      <Input label="PIN code" name="pin" maxLength={6} inputMode="numeric"/>
      <Input label="Buyer GSTIN (optional)" name="gstin" maxLength={15} required={false}/>
    </div>}
  </>
}

export function Buyer({ required }: { required: boolean }) {
  const [named, name] = useState(false)
  return <section className="workspace-stack billing-section">
    <div className="workspace-fields">
      <Select name="buyer" label="Buyer" value={required || named ? 'business' : 'walk-in'}
        options={required ? { business: 'Named buyer required' } : { 'walk-in': 'Anonymous walk-in', business: 'Named buyer' }}
        onChange={e => name(e.target.value === 'business')}/>
    </div>
    {(required || named) && <Details/>}
  </section>
}
