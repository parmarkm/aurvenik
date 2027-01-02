import { useEffect, useRef, useState } from 'react'
import { MapPin, Plus } from 'lucide-react'
import type { Company } from '../../../shared/company'
import { siteInputSchema, type Site, type SiteInput } from '../../../shared/site'
import type { SiteDraft } from '../../../shared/sitePrompt'
import type { CompanyRequest } from './companyRequest'
import { newId } from '../../operation'
import { useCompanyList } from './useCompany'
import { Registrations } from './Registrations'
import { SiteDetails, SiteFields } from './SiteFields'

const blank: SiteDraft = { location: '', code: '', stateCode: '', activities: [] }
type Props = { company: Company; proposal?: CompanyRequest }
type Sites = ReturnType<typeof useSites>

function useSites({ company, proposal }: Props) {
  const state = useCompanyList<Site, SiteInput>('/api/company/sites')
  const [draft, set] = useState<SiteDraft>()
  const [review, select] = useState<SiteInput>()
  const [id, identify] = useState(newId)
  const change = (next?: SiteDraft) => { select(undefined); set(next) }
  const locked = state.status === 'saving' || state.status === 'uncertain'
  useEffect(() => { if (proposal?.site && !locked) change(proposal.site) }, [proposal])
  const input = siteInputSchema.safeParse({ ...draft, id, companyId: company.id })
  async function submit() {
    if (!review) return input.success && select(input.data)
    if (await state.save(review)) {
      change()
      identify(newId())
    }
  }
  return { ...state, draft, change, review, input, submit, locked }
}

function SiteEditor({ data }: { data: Sites }) {
  const { draft, change, review, input, locked, status } = data
  if (!draft) return <button className="secondary" onClick={() => change(blank)}><Plus size={16}/>Add site</button>
  const complete = draft.code && draft.stateCode && draft.location && draft.activities.length > 0
  return <>
    <fieldset disabled={locked} className="site-form">
      <SiteFields draft={draft} change={change}/>
      {complete && !input.success && <p role="alert">{input.error.issues[0].message}</p>}
    </fieldset>
    {review && <div className="company-review" role="status">
      <h3>Review operating site</h3><SiteDetails site={review}/>
      <p>This adds a location only. Stock and registrations stay unchanged.</p>
    </div>}
    {status === 'uncertain' && <p role="alert">Save unconfirmed. Retry the same site request.</p>}
    <div className="brand-link-actions">
      {!locked && <button className="secondary" onClick={() => change()}>Cancel site</button>}
      <button className="primary" onClick={data.submit} disabled={!input.success || status === 'saving'}>
        {status === 'uncertain' ? 'Retry site' : status === 'saving' ? 'Saving…' : review ? 'Confirm site' : 'Review site'}
      </button>
    </div>
  </>
}

export function SitesCard(props: Props) {
  const data = useSites(props)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const missingSite = props.proposal?.registration && data.record?.length === 0
    if (props.proposal?.outletSetup || missingSite || (data.draft && !props.proposal?.mapping)) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [props.proposal, data.status, !!data.draft])
  return <><section ref={ref} aria-label="Operating sites" className="settings-card company">
    <header><MapPin size={22} aria-hidden/>
      <div><h2>Operating sites</h2><p>Record where {props.company.legalName} prepares and sells products. Assign the counter outlet in Settings → POS.</p></div>
    </header>
    <div className="settings-body">
      {props.proposal?.registration && data.record?.length === 0 && <p role="alert">Add an operating site first.</p>}
      {data.message && <p role="alert">{data.message}</p>}
      {data.record?.map(site => <SiteDetails key={site.id} site={site}/>)}
      {data.status === 'loading' ? <p role="status">Loading sites…</p> :
        data.status === 'failed' ? <button className="secondary" onClick={data.reload}>Reload sites</button> :
        <SiteEditor data={data}/>}
    </div>
  </section>
    {!!data.record?.length && <Registrations sites={data.record} proposal={props.proposal}/>}
  </>
}
