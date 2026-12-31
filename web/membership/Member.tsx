import { BadgeCheck, IdCard } from 'lucide-react'
import { Modal } from '../Modal'
import { PrivateView } from '../StaffGate'
import { Discount } from './Discount'
import { LookupForm } from './LookupForm'
import type { MemberCheck } from './useMemberCheck'
import './member.css'

function Comparison({ check }: { check: MemberCheck }) {
  const { card, busy } = check.view
  if (!card) return null
  const verified = card.status === 'verified'
  return <>
    <section className="member-card" aria-live="polite">
      {verified ? <BadgeCheck/> : <IdCard/>}
      <div><h3>{card.maskedCard}</h3>
        <p>{card.wallet === 'family' ? 'Family member · Uses primary wallet' : 'Primary member · Own wallet'}</p>
      </div>
    </section>
    {verified ? <p>Membership verified for this order. Editing the basket clears this check.</p> :
      <p>Active membership. Compare the ending privately with the member’s card. Only verify if it matches.</p>}
    {verified && check.discount && <button className="primary" disabled={busy} onClick={check.discount}>Review discount</button>}
    <button className={verified ? 'secondary' : 'primary'} disabled={busy} onClick={() => check.submit()}>
      {busy ? 'Checking…' : verified ? 'End check' : 'Verify member'}
    </button>
  </>
}

function Panel({ check }: { check: MemberCheck }) {
  if (check.view.discount) return <Discount check={check} review={check.view.discount}/>
  const { card, error, busy } = check.view
  const verified = card?.status === 'verified'
  const title = verified ? 'Member verified' : card ? 'Check the match' : 'Find a member'
  return <Modal title={title} close={check.close}>
    <div className="member-panel">
      <p className="member-practice">Practice only · Charge still uses the regular price</p>
      {error && <p role="alert">{error}</p>}
      {card ? <Comparison check={check}/> : <LookupForm key={error} check={check}/>}
      <button className="member-back" onClick={check.close}>
        {verified || (busy && card) ? 'Back to basket' : busy ? 'Cancel check' : 'Continue without membership'}
      </button>
    </div>
  </Modal>
}

export function Member({ check }: { check: MemberCheck }) {
  if (!check.allowed) return null
  const { card, visible } = check.view
  const verified = card?.status === 'verified'
  return <>
    <button className="cart-member" aria-label={verified ? 'Member verified' : 'Member'} aria-haspopup="dialog"
      onClick={check.open} disabled={!check.enabled}>
      {verified ? <><BadgeCheck size={17}/>Verified</> : <><IdCard size={17}/>Member</>}
    </button>
    {(visible || verified) && <PrivateView/>}
    {visible && <Panel check={check}/>}
  </>
}
