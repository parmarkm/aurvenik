import type { Sale } from '../../shared/contracts'
import { inr } from '../rupee'

// Only the paid receipt projection is printable. Never re-read the member profile.
export function MemberSavings({ member }: { member: NonNullable<Sale['membership']> }) {
  return <dl className="counter-tax">
    <div><dt>ARK · {member.wallet === 'family' ? 'Family' : 'Primary'}</dt><dd>{member.maskedCard}</dd></div>
    <div><dt>Menu total</dt><dd>{inr(member.original)}</dd></div>
    <div><dt>Lifetime saving</dt><dd>{inr(-member.lifetime)}</dd></div>
    <div><dt>Extra saving</dt><dd>{inr(-member.extra)}</dd></div>
    <div><dt><b>Member savings</b></dt><dd><b>{inr(member.saving)}</b></dd></div>
  </dl>
}
