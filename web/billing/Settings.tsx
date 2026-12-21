import type { BillingPreview, Policy, Terms } from '../../shared/billing'
import { labels, roleCategory, suggestedCodes, type Role } from '../../shared/billingJournal'
import { Input, Select } from './fields'

const advance = { none: 'No advance', booking: 'Advance on booking', 'before-pickup': 'Advance before pickup' }
export const roles = Object.keys(labels) as Role[]

export function TermSummary({ terms }: { terms: Terms }) {
  return <p>{advance[terms.advance]} · Credit balance due {terms.days ? terms.days + ' days after issue' : 'on issue'}</p>
}

export function Settings({ policy }: { policy?: Policy }) {
  return <>
    <div className="workspace-fields">
      <Select label="Advance due" name="advance" options={advance} defaultValue={policy?.terms.advance}/>
      <Input label="Balance due in days" name="days" type="number" min={0} max={365} defaultValue={policy?.terms.days ?? 0}/>
    </div>
    <p>Each pre-order keeps the agreed terms. These terms set due dates only. No advance is collected here.</p>
    <h3>Sales accounts</h3>
    <p>{policy ? 'Saved account links are fixed.' : 'Enter an existing account code or review the suggested new codes.'}</p>
    <div className="billing-grid">{roles.map(role =>
      <Input key={role} label={labels[role]} name={role} readOnly={!!policy} maxLength={20}
        defaultValue={policy?.mapping[role] ?? suggestedCodes[role]}/>
    )}</div>
  </>
}

export function SettingsReview({ policy, accounts }: { policy: Policy; accounts: BillingPreview['accounts'] }) {
  return <>
    <TermSummary terms={policy.terms}/>
    <ul className="books-list">{roles.map(role => {
      const code = policy.mapping[role]
      return <li key={role}>
        <div><strong>{labels[role]}</strong><p>{code} · {roleCategory[role]}</p></div>
        <span className="books-tag">{accounts?.some(account => account.code === code) ? 'Add account' : 'Existing'}</span>
      </li>
    })}</ul>
  </>
}
