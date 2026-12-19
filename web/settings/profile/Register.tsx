import type { ProfileRecord } from '../../../shared/profile'
import { SiteRegister } from './SiteRegister'
import type { EditProps } from './useReview'
import { Banks } from './Banks'
import { Documents } from './Documents'
import { Directors } from './Directors'
import { ProfileEditor } from './Editor'
import { sections } from './fields'

type Props = EditProps & { dirty: boolean }
export type RegisterProps = Props & {
  today: string
  rows: ProfileRecord[]
  edit: (record: ProfileRecord) => void
}

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

export function Register(props: Props) {
  const { data, intent, open } = props
  const section = intent.section
  const { title, add } = sections[section]
  const rows = data.records.filter(row => row.section === section)
  const edit = (record: ProfileRecord) => open({ section, action: 'edit', recordId: record.recordId })
  const common = { ...props, rows, edit, today: calendar.format(new Date()) }
  if (!add || intent.action === 'edit') {
    return section === 'licences' ? <SiteRegister {...common}/> : <ProfileEditor {...props}/>
  }
  return <div className="settings-body">
    <div className="profile-tools">
      <h3>{title}</h3>
      <button disabled={props.dirty} className="primary" onClick={() => open({ section, action: 'edit' })}>{add}</button>
    </div>
    {section === 'licences' && <SiteRegister {...common}/>}
    {section === 'documents' && <Documents {...common}/>}
    {section === 'banks' && <Banks {...common}/>}
    {section === 'directors' && <Directors {...common}/>}
  </div>
}
