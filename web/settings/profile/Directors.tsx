import { termStatus } from '../../../shared/profile/directors'
import type { ProfileRecord } from '../../../shared/profile'
import type { Field } from './fields'
import type { RegisterProps } from './Register'

export const directors: Field[] = [
  { key: 'name', label: 'Full name', required: true },
  { key: 'din', label: 'DIN', required: true, fixed: true },
  { key: 'designation', label: 'Designation', required: true },
  { key: 'from', label: 'Appointment date', type: 'date', required: true, fixed: true },
  { key: 'resigned', label: 'Resignation date', type: 'date' },
  { key: 'phone', label: 'Mobile number', type: 'tel' },
  { key: 'email', label: 'Email address', type: 'email' },
  { key: 'staff', label: 'Staff username' },
  { key: 'signatory', label: 'Authorised signatory', required: true, options: [['yes', 'Yes'], ['no', 'No']] },
  { key: 'scope', label: 'Signing authority' },
]

type RowProps = Pick<RegisterProps, 'edit' | 'today'> & { record: ProfileRecord }

function Director({ record, edit, today }: RowProps) {
  const v = record.values
  return <li>
    <div>
      <strong>{v.name}</strong>
      <p>{v.designation} · DIN {v.din}</p>
      <p>{termStatus(v, today)} · {v.from}{v.resigned && ' to ' + v.resigned}</p>
      {v.signatory === 'yes' && <p>Signing authority · {v.scope}</p>}
    </div>
    <button className="secondary" aria-label={'Edit ' + v.name} onClick={() => edit(record)}>Edit</button>
  </li>
}

export function Directors({ rows, edit, today, intent, open }: RegisterProps) {
  const signing = intent.filter === 'signatories'
  const shown = signing ? rows.filter(({ values }) =>
    termStatus(values, today) === 'Current' && values.signatory === 'yes') : rows
  return <>
    <div className="profile-tools">
      <button className="secondary" aria-pressed={!signing} onClick={() => open({ section: 'directors', action: 'show' })}>
        All directors
      </button>
      <button className="secondary" aria-pressed={signing}
        onClick={() => open({ section: 'directors', action: 'show', filter: 'signatories' })}>
        Show authorised signatories
      </button>
    </div>
    {signing && <p>Signing authority on {today} · India</p>}
    {!shown.length && <p>{signing ? 'No current signatories.' : 'No directors recorded.'}</p>}
    <ul className="profile-records">{shown.map(record =>
      <Director key={record.recordId} record={record} edit={edit} today={today}/>)}</ul>
  </>
}
