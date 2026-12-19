import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck, Plus } from 'lucide-react'
import type { Site } from '../../../shared/site'
import { registrationOn, type Registration } from '../../../shared/registration'
import type { RegistrationDraft } from '../../../shared/registrationPrompt'
import type { CompanyRequest } from './companyRequest'
import { useRegistrations } from './useRegistrations'
import { RegistrationFields } from './RegistrationFields'

const blank: RegistrationDraft = { code: '', status: '', gstin: '', from: '', through: '' }
type Data = ReturnType<typeof useRegistrations>
type Props = { sites: Site[]; proposal?: CompanyRequest }
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

export function History({ sites, rows }: { sites: Site[]; rows: Registration[] }) {
  const [day, choose] = useState(() => calendar.format(new Date()))
  return <>
    <label>Status on<input type="date" value={day} onChange={e => choose(e.target.value)}/></label>
    {sites.map(site => {
      const current = registrationOn(rows, site.id, day)
      const status = current?.status
      return <div key={site.id}>
        <strong>{site.code} · {status === 'registered' ? 'Registered' : status === 'unregistered' ? 'Unregistered' : 'Unknown'}{current?.gstin && ' · ' + current.gstin}</strong>
        {rows.filter(row => row.siteId === site.id).map(row =>
          <p key={row.id}>{row.from} – {row.through} · {row.gstin || 'Unregistered'} · {row.actor}</p>)}
      </div>
    })}
  </>
}

function RegistrationReview({ data }: { data: Data }) {
  if (!data.review) return null
  const { from, through, gstin } = data.review
  return <div className="company-review" role="status">
    <h3>Review registration</h3>
    <strong>{data.draft?.code} · {gstin || 'Unregistered'}</strong>
    <span>{from} through {through}</span>
    <p>Confirm against your records. This saves the reviewed dates without changing invoices or calculating tax.</p>
  </div>
}

export function RegistrationEditor({ sites, data }: { sites: Site[]; data: Data }) {
  const { draft, change, review, status, input, error, locked } = data
  if (!draft) return <button className="secondary" onClick={() => change(blank)}>
    <Plus size={16}/>Add registration
  </button>
  return <>
    <fieldset disabled={locked} className="site-form">
      <RegistrationFields sites={sites} value={draft} change={change}/>
      {error && <p role="alert">{error}</p>}
    </fieldset>
    <RegistrationReview data={data}/>
    {status === 'uncertain' && <p role="alert">Save unconfirmed. Retry this request to check the result.</p>}
    <div className="brand-link-actions">
      {!locked && <button className="secondary" onClick={() => change()}>Cancel registration</button>}
      <button className="primary" onClick={data.submit} disabled={!input || status === 'saving'}>
        {status === 'uncertain' ? 'Retry registration' : status === 'saving' ? 'Saving…' :
          review ? 'Confirm registration' : 'Review registration'}
      </button>
    </div>
  </>
}

export function Registrations({ sites, proposal }: Props) {
  const data = useRegistrations(sites, proposal?.registration)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (data.draft) ref.current?.scrollIntoView({ block: 'end' })
  }, [proposal, data.status, !!data.draft])
  return <section ref={ref} aria-label="Registrations" className="settings-card company">
    <header><ClipboardCheck size={22} aria-hidden/>
      <div><h2>Registrations</h2><p>GST status by site. Aurvenik checks format and state locally. Verify official records separately.</p></div>
    </header>
    <div className="settings-body">
      {data.message && <p role="alert">{data.message}</p>}
      {data.record && <History sites={sites} rows={data.record}/>}
      {data.status === 'loading' ? <p role="status">Loading registrations…</p> :
        data.status === 'failed' ? <button className="secondary" onClick={data.reload}>Reload registrations</button> :
        <RegistrationEditor data={data} sites={sites}/>}
    </div>
  </section>
}
