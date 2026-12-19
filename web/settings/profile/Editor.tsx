import { useState } from 'react'
import { AttachmentField, AttachmentSummary, documentFields } from './DocumentFields'
import { maskedAccount } from '../../../shared/profile/banks'
import type { Fields } from '../../../shared/profile'
import { sections, type Field } from './fields'
import { useReview, type EditProps, type Editor } from './useReview'

function Control({ field, edit }: { field: Field; edit: Editor }) {
  const { key, label, type, options } = field
  const props = {
    required: field.required, disabled: field.fixed && Object.keys(edit.original).length > 0,
    'aria-label': label, autoComplete: 'off', value: edit.values[key] ?? '',
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      edit.change({ ...edit.values, ...(key === 'kind' && edit.values.relatedId ? { relatedId: '' } : {}), [key]: event.target.value }),
  }
  const caption = field.group ? label.slice(label.indexOf(' ') + 1) : label
  return <label>{caption[0].toUpperCase() + caption.slice(1)}{field.required && ' *'}
    {options ? <select {...props}>
      <option value="">{key === 'siteId' ? 'Company-wide' : 'Choose…'}</option>
      {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select> : <input type={type ?? 'text'} {...props}/>}
  </label>
}

function FieldsGrid({ fields, edit }: { fields: Field[]; edit: Editor }) {
  const groups: Record<string, Field[]> = {}
  for (const field of fields) (groups[field.group ?? ''] ??= []).push(field)
  return Object.entries(groups).map(([name, items]) => <div key={name} className="profile-group">
    {name && <h3>{name}</h3>}
    <div className="period-fields">{items?.map(field => <Control key={field.key} field={field} edit={edit}/>)}</div>
  </div>)
}

function display(field: Field, values: Fields) {
  const value = values[field.key]
  return field.options?.find(([key]) => key === value)?.[1] ?? value
}

function Summary({ edit, fields }: { edit: Editor; fields: Field[] }) {
  const values = edit.review!.values
  return <div className="company-review">
    <h3>Review your changes</h3>
    {edit.original.bank && <strong>{edit.original.bank} · {maskedAccount(edit.original.number)}</strong>}
    {values.file && <AttachmentSummary values={values}/>}
    <dl className="profile-summary">
      {fields.filter(f => values[f.key] !== edit.original[f.key]).map(f => <div key={f.key}>
        <dt>{f.label}</dt>
        <dd>{edit.original[f.key] && <del>{display(f, edit.original)} </del>}{display(f, values) || 'Clear value'}</dd>
      </div>)}
    </dl>
  </div>
}

function Actions({ edit, reading }: { edit: Editor; reading: boolean }) {
  const locked = edit.status !== 'draft' || reading
  return <footer className="settings-actions">
    {!locked && <button className="secondary" onClick={edit.cancel}>Cancel</button>}
    {edit.review ? <>
      {!locked && <button className="secondary" onClick={() => edit.approve(undefined)}>Edit draft</button>}
      <button className="primary" disabled={edit.status === 'saving'} onClick={edit.confirm}>
        {edit.status === 'uncertain' ? 'Retry save' : locked ? 'Saving…' : 'Confirm changes'}
      </button>
    </> : <button className="primary" disabled={!edit.dirty || locked} onClick={edit.preview}>Review changes</button>}
  </footer>
}

export function ProfileEditor(props: EditProps & { fields?: Field[] }) {
  const edit = useReview(props)
  const { title, fields: standard, hint } = sections[props.intent.section]
  const [reading, setReading] = useState(false)
  const file = props.intent.section === 'documents'
  const fields = file ? documentFields(props.data.records, edit.values.kind) : props.fields ?? standard
  return <>
    <div className="settings-body">
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {edit.review ? <Summary edit={edit} fields={fields}/> :
        <fieldset className="profile-inputs" disabled={reading}>
          <FieldsGrid fields={fields} edit={edit}/>
          {file && <AttachmentField edit={edit} reading={setReading}/>}
          {reading && <p role="status">Reading file…</p>}
        </fieldset>}
      {edit.message && <p role="alert">{edit.message}</p>}
      {edit.status === 'stale' && <button className="secondary" onClick={() => props.refresh(false)}>Reload profile</button>}
      {edit.status === 'uncertain' && <p role="alert">Save unconfirmed. Retry to check the original request.</p>}
    </div>
    <Actions edit={edit} reading={reading}/>
  </>
}
