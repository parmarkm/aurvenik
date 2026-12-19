import { useState } from 'react'
import type { ProfileRecord } from '../../../shared/profile'
import { expiry } from '../../../shared/profile/statutory'
import { request } from '../../request'
import { downloadAttachment } from './attachments'
import { relatedName } from './DocumentFields'
import type { RegisterProps } from './Register'
import Certificate from './Certificate'

function Download({ record, label }: { record: ProfileRecord; label: string }) {
  const [state, mark] = useState<'ready' | 'busy' | 'failed'>('ready')
  async function download() {
    mark('busy')
    try {
      await downloadAttachment(record.revision, record.values.filename)
      mark('ready')
    } catch { mark('failed') }
  }
  return <div>
    <button className="secondary" disabled={state === 'busy'} onClick={download}>{label}</button>
    {state === 'failed' && <p role="alert">Could not download this version. Try again.</p>}
  </div>
}

function VersionHistory({ id }: { id: string }) {
  const [rows, show] = useState<ProfileRecord[]>()
  const [status, mark] = useState<'ready' | 'loading' | 'failed'>('ready')
  async function toggle() {
    if (rows) return show(undefined)
    mark('loading')
    try {
      const all = await request<ProfileRecord[]>('/api/company/documents')
      show(all.filter(r => r.recordId === id).sort((a, b) => a.revision - b.revision))
      mark('ready')
    } catch { mark('failed') }
  }
  return <div className="profile-history">
    <button className="secondary" aria-expanded={!!rows} disabled={status === 'loading'} onClick={toggle}>Version history</button>
    {status === 'failed' && <p role="alert">Could not load versions. Try again.</p>}
    {rows?.map((r, i) => <div key={r.revision}>
      <p>{r.values.filename} · {new Date(r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
      {r.values.through && <p>Through {r.values.through}</p>}
      <Download record={r} label={'Download version ' + (i + 1)}/>
    </div>)}
  </div>
}

function Evidence({ data, today, edit, rows }: RegisterProps) {
  if (!rows.length) return <p>No company documents recorded.</p>
  return <ul className="profile-records">{rows.map(row => {
    const v = row.values
    const related = data.records.find(item => item.recordId === v.relatedId)
    return <li key={row.recordId}>
      <div><strong>{v.title}</strong>
        <p>{v.kind} · {v.filename}</p>
        {related && <p>{relatedName(related)}</p>}
        <p>{v.from && 'From ' + v.from} {v.through && 'through ' + v.through}</p>
        <p>{expiry(v.through, today)}</p>
      </div>
      <div className="profile-tools">
        <Download record={row} label="Download"/>
        <button className="secondary" onClick={() => edit(row)}>New version</button>
      </div>
      <VersionHistory id={row.recordId}/>
    </li>
  })}</ul>
}

export function Documents(props: RegisterProps) {
  const { open, data } = props
  if (props.intent.filter === 'extract') {
    const original = data.records.find(r => r.section === 'details')?.values ?? {}
    return <Certificate legalName={data.company!.legalName} original={original}
      cancel={() => open({ section: 'documents', action: 'show' })}
      apply={values => open({ section: 'details', action: 'edit', values })}/>
  }
  return <>
    <button className="secondary" onClick={() => open({ section: 'documents', action: 'show', filter: 'extract' })}>
      Read incorporation certificate
    </button>
    <p>Files stay in this counter’s private database. Renewal notices cover the next 60 days.</p>
    <Evidence {...props}/>
  </>
}
