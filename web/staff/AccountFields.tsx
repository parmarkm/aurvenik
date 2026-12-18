import { useState, type FormEvent } from 'react'
import { directoryInputSchema, type DirectoryInput } from '../../shared/directory'
import type { StaffRole } from '../../shared/staff'
import { Credentials } from '../auth/Credentials'
import { newId } from '../operation'
import { responsibilities, roles, visibleRoles, type Edit } from './access'

type Props = { edit: Edit; review: (input: DirectoryInput) => void }

type Picker = { value: StaffRole; select: (role: StaffRole) => void; before: Edit['before'] }

function RolePicker({ value, select, before }: Picker) {
  const options = visibleRoles(before ? [before] : [])
  return <div className="staff-role">
    <label className="workspace-label">Role
      <select className="workspace-control" value={value} onChange={event => select(event.target.value as StaffRole)}>
        {options.map(role => <option key={role} value={role}>{roles[role]}</option>)}
      </select>
    </label>
    <p>{responsibilities(value)}</p>
  </div>
}

function useFields({ edit, review }: Props) {
  const [role, select] = useState(edit.target.role)
  const [error, warn] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const username = String(data.get('username') ?? edit.target.username).trim()
    if (!edit.before && edit.existing.some(person => person.username === username)) {
      return warn('That username already exists. Choose another username.')
    }
    if (data.get('password') !== data.get('repeat')) return warn('The passwords must match.')
    const password = data.get('password')
    const result = directoryInputSchema.safeParse({
      operationId: newId(), revision: edit.revision, username, role, active: edit.target.active,
      ...(password ? { password } : {}),
    })
    if (!result.success) return warn('Check the username and password requirements.')
    review(result.data)
  }
  return { role, select, submit, error }
}

export function AccountFields(props: Props) {
  const { edit } = props
  const { role, select, submit, error } = useFields(props)
  return <form className="workspace-stack staff-editor" onSubmit={submit}>
    {edit.before ? <p>Account · <strong>{edit.before.username}</strong></p> :
      <label className="workspace-label">Username
        <input className="workspace-control" name="username" autoComplete="off" autoCapitalize="none"
          required maxLength={48} defaultValue={edit.target.username} aria-describedby="username-help"/>
      </label>}
    {!edit.before && <p id="username-help">Start with a lowercase letter or number. Dots, underscores and hyphens are allowed.</p>}
    {edit.action !== 'reset' && <RolePicker before={edit.before} value={role} select={select}/>}
    {(edit.action === 'create' || edit.action === 'reset') && <Credentials/>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <button className="primary" disabled={edit.action === 'role' && role === edit.before?.role}>Review changes</button>
  </form>
}
