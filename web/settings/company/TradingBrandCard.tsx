import { useEffect, useRef, useState } from 'react'
import { Store } from 'lucide-react'
import type { Company } from '../../../shared/company'
import type { BrandInput, TradingBrand } from '../../../shared/tradingBrand'
import { SitesCard } from './SitesCard'
import { newId } from '../../operation'
import { useCompanyRecord } from './useCompany'
import type { CompanyRequest } from './companyRequest'

type Props = { company: Company; proposal?: CompanyRequest; receiptName: string; dirty: boolean }
type BrandState = ReturnType<typeof useCompanyRecord<TradingBrand, BrandInput>>

function LinkReview({ company, proposal, receiptName, dirty, state }: Props & { state: BrandState }) {
  const [review, select] = useState<BrandInput>()
  const begin = () => select({ id: newId(), companyId: company.id, name: receiptName })
  const locked = state.status !== 'ready'
  useEffect(() => { if (proposal?.brand === 'link' && !dirty && !locked) begin() }, [proposal])
  useEffect(() => { if (dirty && !locked) select(undefined) }, [dirty])
  if (dirty && !locked) return <p role="status">Save or discard General changes before linking the brand.</p>
  if (!review) return <button className="secondary" onClick={begin}>Review brand link</button>
  return <>
    <div className="company-review">
      <h3>Review brand link</h3>
      <strong>{review.name}</strong><span>Operated by {company.legalName}</span>
      <p>The link keeps this name as its starting point. Issued receipts stay unchanged.</p>
    </div>
    {state.status === 'uncertain' && <p role="alert">Link unconfirmed. Retry to check this request.</p>}
    <div className="brand-link-actions">
      {!locked && <button className="secondary" onClick={() => select(undefined)}>Cancel link</button>}
      <button className="primary" disabled={state.status === 'saving'} onClick={() => state.save(review)}>
        {state.status === 'uncertain' ? 'Retry brand link' : state.status === 'saving' ? 'Linking…' : 'Confirm brand link'}
      </button>
    </div>
  </>
}

function LinkedBrand({ brand, company, receiptName }: Props & { brand: TradingBrand }) {
  return <div className="company-review" role="status">
    <strong>{receiptName}</strong>
    <span>Operated by {company.legalName}</span>
    {brand.nameAtLink !== receiptName && <p>Originally linked as {brand.nameAtLink}</p>}
  </div>
}

export function TradingBrandCard(props: Props) {
  const state = useCompanyRecord<TradingBrand, BrandInput>('/api/company/brand')
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (props.proposal?.brand || (!state.record && (props.proposal?.outletSetup || props.proposal?.site || props.proposal?.registration))) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [props.proposal, state.status])
  return <><section ref={ref} aria-label="Trading brand" className="settings-card company">
    <header><Store size={22} aria-hidden/>
      <div><h2>Trading brand</h2><p>Connect the receipt name to its legal company.</p></div>
    </header>
    <div className="settings-body">
      {!state.record && (props.proposal?.site || props.proposal?.registration) && <p>Link the brand before adding sites.</p>}
      {state.message && <p role="alert">{state.message}</p>}
      {state.status === 'loading' ? <p role="status">Loading brand…</p> :
        state.status === 'failed' ? <button className="secondary" onClick={state.reload}>Reload brand</button> :
        state.record ? <LinkedBrand {...props} brand={state.record}/> : <LinkReview {...props} state={state}/>}
    </div>
  </section>
    {state.record && <SitesCard company={props.company} proposal={props.proposal}/>}
  </>
}
