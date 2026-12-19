import { useEffect } from 'react'
import { categories } from '../../../shared/profile/licences'
import { expiry, matchingSites, reviewGaps } from '../../../shared/profile/statutory'
import type { Site } from '../../../shared/site'
import { RegistrationEditor, History } from '../company/Registrations'
import { useRegistrations } from '../company/useRegistrations'
import type { Field } from './fields'
import type { RegisterProps } from './Register'

export const licences: Field[] = [
  { key: 'kind', label: 'Licence type', required: true, options: categories.map(k => [k, k]) },
  { key: 'number', label: 'Registration number', required: true },
  { key: 'siteId', label: 'Operating site', options: [] },
  { key: 'authority', label: 'Issuing authority' },
  { key: 'from', label: 'Valid from', type: 'date' },
  { key: 'through', label: 'Valid through', type: 'date' },
  { key: 'other', label: 'Custom name for Other' },
]

type Props = RegisterProps & { sites: Site[] }

function Licences({ intent, rows, today, sites, edit }: Props) {
  const window = intent.filter === 'expiry'
  const days = intent.days ?? 60
  const shown = window ? rows.filter(r => expiry(r.values.through, today, days) === 'Due for renewal') : rows
  return <>
    <h3>{window ? `Renewals within ${days} days of ${today}` : 'Licences and other registrations'}</h3>
    {!shown.length && <p>{window ? 'No expiry dates in this window.' : 'No licences recorded.'}</p>}
    <ul className="profile-records">{shown.map(record => {
      const v = record.values
      return <li key={record.recordId}>
        <div>
          <strong>{v.other || v.kind} · {v.number}</strong>
          <p>{sites.find(s => s.id === v.siteId)?.code ?? 'Company'}{v.authority && ' · ' + v.authority}</p>
          <p>{v.from && 'From ' + v.from} {v.through && 'through ' + v.through}</p>
          <strong>{expiry(v.through, today, days)}</strong>
        </div>
        <button className="secondary" onClick={() => edit(record)}>Edit licence</button>
      </li>
    })}</ul>
  </>
}

function TaxView(props: Props) {
  const { sites, intent, today, mark } = props
  const selected = matchingSites(sites, intent.site)
  const data = useRegistrations(selected)
  useEffect(() => { mark(!!data.draft) }, [!!data.draft])
  if (data.status === 'failed') return <button className="secondary" onClick={data.reload}>Retry registrations</button>
  if (!data.record) return <p role="status">Loading registrations…</p>
  if (intent.filter === 'gaps') {
    const gaps = reviewGaps(props.data.records, sites, data.record, today)
    return <div className="company-review">
      <h3>Information to review · {today}</h3>
      {gaps.length ? gaps.map(item => <p key={item}>{item}</p>) : <p>No gaps found in these checks.</p>}
      <p>Check which requirements apply. This list cannot certify compliance.</p>
    </div>
  }
  if (!selected.length) return <p>No matching site. Check operating sites in General.</p>
  return <>
    <h3>GSTIN by site</h3>
    {intent.site && selected.length > 1 && <p role="status">Several sites match. Review each site separately.</p>}
    {data.message && <p role="alert">{data.message}</p>}
    <History sites={selected} rows={data.record}/>
    <RegistrationEditor sites={selected} data={data}/>
  </>
}

function Lookup({ open, intent, dirty, sites }: Props) {
  const base = { section: 'licences', action: 'show' } as const
  return <>
    <div className="profile-tools">
      <button disabled={dirty} className="secondary" onClick={() => open(base)}>All registrations</button>
      <button disabled={dirty} className="secondary" onClick={() => open({ ...base, filter: 'expiry' })}>
        Expiring in 60 days
      </button>
      <button disabled={dirty} className="secondary" onClick={() => open({ ...base, filter: 'gaps' })}>
        Review missing information
      </button>
    </div>
    {!dirty && !intent.filter && <label>GSTIN lookup
      <select value={intent.site || ''} onChange={e => open({ ...base, filter: 'gst', site: e.target.value })}>
        <option value="">All sites</option>
        <option value="bakery">Bakery production</option><option value="cafe">Café service</option>
        {sites.map(s => <option key={s.id}>{s.code}</option>)}
      </select>
    </label>}
  </>
}

export function TaxAndLicences(props: Props) {
  const { intent, dirty } = props
  return <>
    <Lookup {...props}/>
    {intent.filter !== 'expiry' && <TaxView {...props}/>}
    {!dirty && (!intent.filter || intent.filter === 'expiry') && <Licences {...props}/>}
  </>
}
