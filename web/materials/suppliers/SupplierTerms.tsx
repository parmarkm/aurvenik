import { fitsCredit, type CreditTerms } from '../../../shared/planning/supplierCredit'
import { money } from '../../format'
import type { Profile } from './directory'
import type { SupplierInput } from './supplierDraft'

const days = (value: number) => value + (value === 1 ? ' day' : ' days')

export function TermsEditor({ source }: { source?: Pick<Profile, 'leadDays' | 'creditDays' | 'creditLimit'> }) {
  return <fieldset className="supplier-terms">
    <legend>Delivery and credit</legend>
    <p>Leave unknown terms blank. Enter 0 days for same-day delivery or payment on receipt.</p>
    <div>
      <label className="workspace-label">Delivery lead time (days)
        <input className="workspace-control" name="leadDays" inputMode="numeric" defaultValue={source?.leadDays}/>
      </label>
      <label className="workspace-label">Credit period (days)
        <input className="workspace-control" name="creditDays" inputMode="numeric" defaultValue={source?.creditDays}/>
      </label>
      <label className="workspace-label">Credit limit (₹)
        <input className="workspace-control" name="creditLimit" inputMode="decimal"
          defaultValue={source?.creditLimit === undefined ? '' : (source.creditLimit / 100).toFixed(2)}/>
      </label>
    </div>
  </fieldset>
}

export function TermsReview({ input, source }: { input: SupplierInput; source?: Profile }) {
  const { leadDays, creditDays, creditLimit } = input
  return <>
    {(leadDays ?? source?.leadDays) !== undefined && <div>
      <dt>Delivery lead time</dt><dd>{leadDays === undefined ? 'Removed' : leadDays ? days(leadDays) : 'Same day'}</dd>
    </div>}
    {(creditDays ?? source?.creditDays) !== undefined && <div>
      <dt>Credit period</dt><dd>{creditDays === undefined ? 'Removed' : creditDays ? days(creditDays) : 'Pay on receipt'}</dd>
    </div>}
    {(creditLimit ?? source?.creditLimit) !== undefined && <div>
      <dt>Credit limit</dt><dd>{creditLimit === undefined ? 'Removed' : money(creditLimit)}</dd>
    </div>}
  </>
}

export function CreditSummary({ terms }: { terms?: CreditTerms }) {
  if (!terms?.creditDays) return null
  if (terms.availableCredit === undefined) return <p>Confirm the credit limit before relying on supplier credit.</p>
  return <p className="workspace-status">
    <strong>{money(terms.availableCredit)} estimated credit available</strong>
    {' '}after {money(terms.outstanding)} outstanding and {money(terms.committed)} in open orders.
  </p>
}

function creditText(terms: CreditTerms, total: number) {
  if (terms.creditDays === undefined) return
  if (terms.creditDays === 0) return 'Pay on receipt'
  const room = terms.availableCredit
  const note = room === undefined ? 'verify limit' : fitsCredit(terms, total) ? 'within limit' : 'above available credit'
  return days(terms.creditDays) + ' credit · ' + note
}

export function QuoteTerms({ terms, total }: { terms?: CreditTerms; total: number }) {
  if (!terms) return null
  const lead = terms.leadDays === undefined ? '' : terms.leadDays ? days(terms.leadDays) + ' to deliver' : 'Same-day delivery'
  const summary = [lead, creditText(terms, total)].filter(Boolean).join(' · ')
  return summary ? <p>{summary}</p> : null
}
