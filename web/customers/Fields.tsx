import { useState } from 'react'
import { states } from '../../shared/siteOptions'
import { normalizePhone, type CustomerDraft } from '../../shared/customers'

type FieldsProps = { profile?: CustomerDraft; phone: string; permissions: boolean }

function Billing({ data }: { data?: CustomerDraft['business'] }) {
  const [show, setShow] = useState(!!data)
  return <>
    <label className="customer-option"><input type="checkbox" name="business" checked={show}
      onChange={e => setShow(e.target.checked)}/>Include business billing details</label>
    {show && <>
      <label className="workspace-label">Business name
        <input className="workspace-control" name="businessName" required defaultValue={data?.name} maxLength={120}/></label>
      <label className="workspace-label">Billing address
        <input className="workspace-control" name="address" required defaultValue={data?.address} maxLength={240}/></label>
      <label className="workspace-label">Billing state or territory
        <select className="workspace-control" name="state" required defaultValue={data?.state ?? ''}>
          <option value="">Choose state or territory</option>
          {Object.entries(states).sort().map(([code, name]) => <option value={code} key={code}>{code} · {name}</option>)}
        </select></label>
      <div className="customer-pair">
        <label className="workspace-label">PIN code
          <input className="workspace-control" name="pin" inputMode="numeric" required maxLength={6} defaultValue={data?.pin}/></label>
        <label className="workspace-label">GSTIN (optional)
          <input className="workspace-control" name="gstin" maxLength={15} defaultValue={data?.gstin}/></label>
      </div>
    </>}
  </>
}

function Occasions({ profile }: Pick<FieldsProps, 'profile'>) {
  return <div className="customer-pair">
    <label className="workspace-label">Birthday (optional)
      <input className="workspace-control" name="birthday" maxLength={5} placeholder="MM-DD" defaultValue={profile?.birthday}/>
    </label>
    <label className="workspace-label">Anniversary (optional)
      <input className="workspace-control" name="anniversary" maxLength={5} placeholder="MM-DD" defaultValue={profile?.anniversary}/>
    </label>
  </div>
}

function Identity({ profile, phone, change }: Omit<FieldsProps, 'permissions'> & { change: (value: string) => void }) {
  return <>
    <div className="customer-pair">
      <label className="workspace-label">Customer name
        <input data-start className="workspace-control" name="name" required maxLength={100} defaultValue={profile?.name}/></label>
      <label className="workspace-label">Phone number
        <input className="workspace-control" name="phone" type="tel" required value={phone} maxLength={48}
          onChange={e => change(e.target.value)}/></label>
    </div>
    <label className="workspace-label">Email (optional)
      <input className="workspace-control" type="email" name="email" maxLength={254} defaultValue={profile?.email}/></label>
    <Occasions profile={profile}/>
    <Billing data={profile?.business}/>
  </>
}

export function NumberWarning() {
  return <p role="status" className="workspace-error">
    Changing the phone removes verification and both permissions. Ask again after saving the new number.
  </p>
}

function Choices({ profile, changed }: { profile?: CustomerDraft; changed: boolean }) {
  return <>
    {changed ? <NumberWarning/> : <div className="customer-choices">
      <p>Confirm each choice separately. Uncheck a box to withdraw permission.</p>
      <label className="customer-option"><input type="checkbox" name="contact"
        defaultChecked={profile?.contact}/>Contact about orders</label>
      <label className="customer-option"><input type="checkbox" name="campaign"
        defaultChecked={profile?.campaign}/>Marketing and offers</label>
    </div>}
    <label className="customer-option"><input type="checkbox" name="consent" required/>Permission to save these details</label>
  </>
}

export function Fields({ profile, phone, permissions }: FieldsProps) {
  const [value, change] = useState(profile?.phone ?? phone)
  const normalized = normalizePhone(value)
  return <>
    {permissions ? <p>{profile && Array.from(profile.name)[0]}… · •••• {profile?.phone.slice(-4)}</p> : <Identity profile={profile} phone={value} change={change}/>}
    <Choices key={normalized ?? value} profile={profile} changed={!permissions && !!profile && normalized !== profile.phone}/>
  </>
}
