import type { ProfileRecord } from '../../../shared/profile'
import type { ProfileIntent } from '../../../shared/profilePrompt'
import type { EditProps } from './useReview'
import { Directors } from './Directors'
import { ProfileEditor } from './Editor'
import { sections } from './fields'

type Props = EditProps & { open: (intent: ProfileIntent) => void }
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
  if (!add || intent.action === 'edit') return <ProfileEditor {...props}/>
  const rows = data.records.filter(row => row.section === section)
  const edit = (record: ProfileRecord) => open({ section, action: 'edit', recordId: record.recordId })
  const common = { ...props, rows, edit, today: calendar.format(new Date()) }
  return <div className="settings-body">
    <div className="profile-tools">
      <h3>{title}</h3>
      <button className="primary" onClick={() => open({ section, action: 'edit' })}>{add}</button>
    </div>
    {section === 'directors' && <Directors {...common}/>}
  </div>
}
