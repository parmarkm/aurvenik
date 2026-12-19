import type { Site } from '../../../shared/site'
import { useCompanyList } from '../company/useCompany'
import { ProfileEditor } from './Editor'
import { licences, TaxAndLicences } from './Licences'
import type { RegisterProps } from './Register'

export function SiteRegister(props: RegisterProps) {
  const { record: sites, status, reload } = useCompanyList<Site, never>('/api/company/sites')
  if (status === 'failed') return <button className="secondary" onClick={reload}>Reload sites</button>
  if (!sites) return <p className="settings-body" role="status">Loading operating sites…</p>
  const options = sites.map<[string, string]>(s => [s.id, s.code + ' · ' + s.location])
  const fields = licences.map(field => field.key === 'siteId' ? { ...field, options } : field)
  if (props.intent.action === 'edit') return <ProfileEditor {...props} fields={fields}/>
  return <TaxAndLicences {...props} sites={sites}/>
}
