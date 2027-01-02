import { BadgeCheck, IdCard, UserRound } from 'lucide-react'
import { Modal } from '../Modal'
import { PrivateView } from '../StaffGate'
import { money } from '../format'
import { Discount } from './Discount'
import { Setup } from './Setup'
import type { MemberCheck } from './useMemberCheck'
import './member.css'

function Identity({ check }: { check: MemberCheck }) {
  const { card, beforeItems } = check.view
  if (!card) return null
  const verified = card.status === 'verified'
  const details = verified ? card.details : undefined
  return <>
    <section className="member-card" aria-live="polite">
      {verified ? <BadgeCheck/> : <IdCard/>}
      <div>
        <h3>{details?.displayName || card.maskedCard}</h3>
        {details?.displayName && <p>{card.maskedCard}</p>}
        <p>{card.wallet === 'family' ? 'Family member · Uses primary wallet' : 'Primary member · Own wallet'}</p>
        {details && <p>Profile rate · {details.rateBps / 100}%</p>}
      </div>
    </section>
    {details && <section className="member-preferences">
      <b>Shared preferences</b>
      {details.preferences.length ? <ul>{details.preferences.map((choice, i) =>
        <li key={i}>{choice}</li>)}</ul> : <p>No preferences shared.</p>}
    </section>}
    {!verified ? <p>Active membership. Compare the ending privately with the member’s card. Only verify if it matches.</p> :
      <p>Membership verified for this order. {details?.checkout === false
        ? 'Profile only. Member billing is unavailable. Select Non-member to pay the regular price.'
        : beforeItems ? 'Add items to see the available savings.' : 'Editing the basket requires another check.'}</p>}
  </>
}

function Comparison({ check }: { check: MemberCheck }) {
  const { card, busy } = check.view
  const verified = card?.status === 'verified'
  return <>
    <Identity check={check}/>
    {check.eligible && <button className="primary" disabled={busy} onClick={check.discount}>Review discount</button>}
    <button className={verified ? 'secondary' : 'primary'} disabled={busy} onClick={() => check.submit()}>
      {busy ? 'Checking…' : verified ? 'End check' : 'Verify member'}
    </button>
  </>
}

type Props = { check: MemberCheck; settings?: () => void }

function Panel({ check, settings }: Props) {
  if (check.view.discount) return <Discount check={check} review={check.view.discount}/>
  const { card, error, busy } = check.view
  const verified = card?.status === 'verified'
  const title = verified ? 'Member verified' : card ? 'Check the match' : 'Find a member'
  return <Modal title={title} close={check.close}>
    <div className="member-panel">
      {card && <p className="member-practice">ARK by Nu’Ark · Private check</p>}
      {error && <p role="alert">{error}</p>}
      {card ? <Comparison check={check}/> : <Setup check={check} settings={settings}/>}
      <button className={verified && !check.eligible ? 'primary' : 'member-back'}
        onClick={verified || busy ? check.close : check.regular ?? check.close}>
        {verified || (busy && card) ? 'Back to basket' : busy ? 'Cancel check' : 'Continue without membership'}
      </button>
    </div>
  </Modal>
}

function Status({ check }: { check: MemberCheck }) {
  if (check.customerLinked) return <p>Unlink the customer to check a member.</p>
  if (!check.view.selected) return null
  const card = check.view.card
  if (check.view.busy) return <p role="status">Ending membership check…</p>
  if (!card) return <p role="alert">Verify again or select Non-member to pay the regular price.</p>
  if (card.details?.checkout === false) return <p role="alert">Profile only · {card.details.rateBps / 100}%.
    Select Non-member to pay the regular price.</p>
  if (!check.eligible) return <p>ARK verified · Add items to see savings.</p>
  if (check.issue) return <p role="alert">{check.issue}</p>
  if (!check.result) return <p role="status">Checking the member discount…</p>
  return <p className="member-amount" role="status">
    <span>ARK · {check.result.total.rateBps / 100}% member rate</span>
    <b>Save {money(check.result.total.saving)}</b>
  </p>
}

export function MemberSwitch({ check }: { check: MemberCheck }) {
  if (!check.allowed) return null
  const verified = check.view.card?.status === 'verified'
  const disabled = !check.enabled || check.view.busy
  return <div className="member-choice">
    <div role="group" aria-label="Membership">
      <button aria-pressed={!check.view.selected} disabled={disabled} onClick={check.regular}>
        <UserRound size={16}/>Non-member
      </button>
      <button aria-label={verified ? 'Member verified' : 'Member'} aria-pressed={!!check.view.selected}
        aria-haspopup="dialog" onClick={check.open} disabled={disabled}>
        {verified ? <><BadgeCheck size={17}/>Verified</> : <><IdCard size={17}/>Member</>}
      </button>
    </div>
    <Status check={check}/>
  </div>
}

export function Member({ check, settings }: Props) {
  if (!check.allowed) return null
  return <>
    <MemberSwitch check={check}/>
    {(check.view.visible || check.view.selected) && <PrivateView/>}
    {check.view.visible && <Panel check={check} settings={settings}/>}
  </>
}
