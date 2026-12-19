import type { Site } from '../../../shared/site'
import { states } from '../../../shared/siteOptions'
import type { RegistrationDraft } from '../../../shared/registrationPrompt'

type Props = { sites: Site[]; value: RegistrationDraft; change: (next: RegistrationDraft) => void }

function SitePicker({ sites, value, change }: Props) {
  const selected = sites.find(site => site.code === value.code)
  return <label>Operating site
    <select required value={selected?.id ?? ''} onChange={event => {
      const code = sites.find(site => site.id === event.target.value)?.code ?? ''
      change({ ...value, code, gstin: '' })
    }}>
      <option value="">Choose a site</option>
      {sites.map(site => <option key={site.id} value={site.id}>
        {site.code} · {site.location} · {states[site.stateCode]}
      </option>)}
    </select>
    {!selected && value.code && <span role="alert">Unknown site {value.code}. Check the code.</span>}
  </label>
}

function StatusPicker({ value, change }: Props) {
  return <>
    <label>Registration status
      <select required value={value.status} onChange={event => {
        const status = event.target.value as RegistrationDraft['status']
        change({ ...value, status, gstin: '' })
      }}>
        <option value="">Choose a status</option>
        <option value="registered">Registered</option>
        <option value="unregistered">Unregistered</option>
      </select>
    </label>
    {value.status === 'registered' && <label>GSTIN
      <input required maxLength={15} autoComplete="off" value={value.gstin}
        onChange={event => change({ ...value, gstin: event.target.value.toUpperCase() })}/>
    </label>}
  </>
}

export function RegistrationFields(props: Props) {
  const { value, change } = props
  return <>
    <SitePicker {...props}/>
    <StatusPicker {...props}/>
    <div className="period-fields">
      <label>From date
        <input type="date" required value={value.from} onChange={e => change({ ...value, from: e.target.value })}/>
      </label>
      <label>Through date
        <input type="date" required value={value.through} onChange={e => change({ ...value, through: e.target.value })}/>
      </label>
    </div>
    <p>Include both dates in the reviewed period. Dates outside recorded periods remain unknown.</p>
  </>
}
