import { useEffect, useRef, useState } from 'react'
import { Building2, CheckCircle2 } from 'lucide-react'
import { companyInputSchema, legalNameSchema, type CompanyInput } from '../../../shared/company'
import type { CompanyDraft as Draft } from '../../../shared/companyPrompt'
import { newId } from '../../operation'
import { useCompany } from './useCompany'
import { TradingBrandCard } from './TradingBrandCard'
import type { CompanyRequest } from './companyRequest'
import './company.css'

type Proposal = Draft | undefined
const blank: Draft = { legalName: '', companyType: '' }
type Props = { proposal: Proposal; receiptName: string }

function Fields({ draft, change }: { draft: Draft; change: (value: Draft) => void }) {
  return <>
    <label>Registered legal name
      <input required maxLength={200} value={draft.legalName} autoComplete="off"
        onChange={event => change({ ...draft, legalName: event.target.value })}/>
    </label>
    <label>Company type
      <select required value={draft.companyType}
        onChange={event => change({ ...draft, companyType: event.target.value ? 'private-limited' : '' })}>
        <option value="">Choose company type</option>
        <option value="private-limited">Private limited company</option>
      </select>
    </label>
  </>
}

function Review({ input, receiptName }: { input: CompanyInput; receiptName: string }) {
  return <div className="company-review" role="status">
    <h3>Review legal company</h3>
    <strong>{input.legalName}</strong>
    <span>Private limited company</span>
    <p>Receipts will still show <b>{receiptName}</b>. You can’t edit this company after confirmation.</p>
  </div>
}

function useCompanyDraft(proposal: Proposal, locked: boolean) {
  const [draft, set] = useState<Draft>(proposal ?? blank)
  const [review, check] = useState<CompanyInput>()
  const change = (value: Draft) => { check(undefined); set(value) }
  useEffect(() => { if (proposal && !locked) change(proposal) }, [proposal])
  return { draft, review, check, change }
}

function CompanyEditor({ receiptName, proposal, state }: Props & { state: ReturnType<typeof useCompany> }) {
  const locked = state.status !== 'ready'
  const { draft, review, change, check } = useCompanyDraft(proposal, locked)
  const validName = legalNameSchema.safeParse(draft.legalName)
  function submit() {
    if (state.status === 'saving') return
    if (review) return void state.save(review)
    const input = companyInputSchema.safeParse({ ...draft, expected: null, id: newId() })
    if (input.success) check(input.data)
  }
  return <form onSubmit={event => { event.preventDefault(); submit() }}>
    <fieldset className="settings-body" disabled={locked}>
      <Fields draft={draft} change={change}/>
      {draft.legalName && !validName.success && <p role="alert">Use a single legal name of up to 200 characters.</p>}
      {review && <Review input={review} receiptName={receiptName}/>}
    </fieldset>
    {state.status === 'uncertain' && <p role="alert">Save unconfirmed. Retry the same request to recover the result.</p>}
    <footer className="settings-actions">
      {!locked && <button className="secondary" type="button" onClick={() => change(blank)}>Cancel</button>}
      <button className="primary" disabled={!validName.success || !draft.companyType || state.status === 'saving'}>
        {saveLabel(state.status, !!review)}
      </button>
    </footer>
  </form>
}

function saveLabel(status: string, reviewing: boolean) {
  if (status === 'uncertain') return 'Retry company'
  if (status === 'saving') return 'Saving…'
  return reviewing ? 'Confirm company' : 'Review company'
}

type PanelProps = { proposal?: CompanyRequest; receiptName: string; dirty: boolean }

function useCompanyFocus(props: PanelProps, state: ReturnType<typeof useCompany>) {
  const ref = useRef<HTMLElement>(null)
  const { record: company, status } = state
  useEffect(() => {
    if (props.proposal?.create || (props.proposal && !props.proposal.mapping && !company)) {
      ref.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [props.proposal, company, status])
  return ref
}

export function CompanyCard(props: PanelProps) {
  const state = useCompany()
  const ref = useCompanyFocus(props, state)
  const { record: company, status } = state
  return <><section ref={ref} className="settings-card company" aria-label="Legal company">
    <header>
      <Building2 size={22} aria-hidden/>
      <div><h2>Legal company</h2><p>Keep the registered company separate from your receipt name.</p></div>
    </header>
    {state.message && <p role="alert">{state.message}</p>}
    {status === 'loading' ? <p role="status">Loading company…</p> :
      status === 'failed' ? <p role="alert">Could not load the company.
        <button className="secondary" onClick={state.reload}>Reload company</button></p> :
      company ? <div className="company-saved" role="status">
        <CheckCircle2 size={20} aria-hidden/>
        <div><strong>{company.legalName}</strong><p>Private limited company · Read only</p></div>
      </div> : <CompanyEditor receiptName={props.receiptName} proposal={props.proposal?.create} state={state}/>}
  </section>
    {company && <TradingBrandCard {...props} company={company}/>}
  </>
}
