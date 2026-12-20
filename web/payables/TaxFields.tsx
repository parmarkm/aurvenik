import { useState } from 'react'
import type { PayableBook, TaxPosition } from '../../shared/payables'
import { inr } from '../rupee'
import { Amount, Choice, Destination, Evidence, Facts, Input } from './fields'
import { PurchaseCheck } from './Invoice'
import type { Action, Bill } from './navigation'

type Credit = TaxPosition['credit']

export function CreditFacts({ credit: c }: { credit: Credit }) {
  return <>
    <Facts items={{
      Pending: inr(c.pending), Eligible: inr(c.eligible), Claimed: inr(c.claimed), Reversed: inr(c.reversed), Blocked: inr(c.blocked),
    }}/>
    {c.components ? <p>{Object.entries(c.components).filter(([, amount]) => !!amount)
      .map(([head, amount]) => head.toUpperCase() + ' ' + inr(amount)).join(' · ')}</p>
      : c.tax > 0 && <p className="ap-urgent">No component evidence recorded.</p>}
  </>
}

function Use({ credit }: { credit: Credit }) {
  const [use, select] = useState('')
  return <>
    <Choice name="use" label="Intended use" select={select}>
      <option value="pending">Under review</option>
      <option value="eligible">Fully recoverable</option>
      <option value="shared">Shared · apportion</option>
      <option value="blocked">Fully blocked</option>
    </Choice>
    {use === 'shared' && <Amount label="Recoverable amount (₹)"/>}
    {use === 'eligible' && <p>Review the entire {inr(credit.tax)} for eligibility.</p>}
  </>
}

function Reconciliation() {
  return <>
    <Choice label="GSTR-2B" name="statement">
      <option value="matched">Matched</option>
      <option value="missing">Missing</option>
      <option value="mismatch">Mismatch</option>
      <option value="na">Not applicable</option>
    </Choice>
    <Choice label="IMS" name="ims">
      <option value="accepted">Accepted</option>
      <option value="pending">Pending</option>
      <option value="rejected">Rejected</option>
      <option value="na">Not applicable</option>
    </Choice>
    <Input label="Responsible reviewer" name="reviewer" max={100}/>
    <Input label="Review due" name="due" type="date"/>
  </>
}

type Props = { action: Action; credit: Credit; book: PayableBook; bill: Bill }

export function TaxFields({ action, credit, book, bill }: Props) {
  const amount = action === 'claimITC' ? credit.eligible : action === 'reverseITC' ? credit.claimed : credit.reversed
  return <>
    <CreditFacts credit={credit}/>
    {!credit.components && action === 'reviewITC' && <>
      <p>Link a saved purchase check dated {bill.invoiceDate} to supply the missing tax amounts.
        Without a matching check, keep this line under review or fully blocked.</p>
      <PurchaseCheck book={book} bill={bill}/>
    </>}
    <div className="ap-columns">
      {action === 'reviewITC' ? <><Use credit={credit}/><Reconciliation/></> : <Amount paise={amount}/>}
      <Destination/><Evidence/>
    </div>
    <p>Check the supporting documents and record your decision. No filing is submitted.</p>
  </>
}
