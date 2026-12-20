import { UserPlus } from 'lucide-react'
import { activeStaffLimit } from '../../shared/directory'
import {
  atLimit, externalWarning, limitWarning, orderWarning, responsibilities, roles, visibleRoles,
  type Access, type Intent, type Person,
} from './access'

type Controls = Access & { scope?: (name: string) => string; open: (intent: Intent) => void }

function Actions({ person, username, open, hasOrder, team }: Controls & { person: Person }) {
  const own = person.username === username
  const name = person.username
  return <div className="staff-row-actions">
    {!own && <button className="secondary" aria-label={'Change role for ' + name}
      onClick={() => open({ action: 'role', username: name, role: person.role })}>Change role</button>}
    <button className="secondary" aria-label={'Reset password for ' + name} disabled={own && hasOrder}
      onClick={() => open({ action: 'reset', username: name })}>Reset password</button>
    {!own && <button className="secondary" aria-label={(person.active ? 'Deactivate ' : 'Reactivate ') + name}
      disabled={!person.active && atLimit(team)} onClick={() => open({ action: person.active ? 'disable' : 'enable', username: name })}>
      {person.active ? 'Deactivate' : 'Reactivate'}
    </button>}
  </div>
}

function Row({ person, ...controls }: Controls & { person: Person }) {
  const scope = controls.scope?.(person.username)
  return <li className="staff-row">
    <div className="staff-person">
      <strong>{person.username}{person.username === controls.username && ' (you)'}</strong>
      <span>{roles[person.role]}</span>
      <span className="staff-state" data-active={person.active}>{person.active ? 'Active' : 'Inactive'}</span>
    </div>
    {scope && <p className="workforce-account">{scope}</p>}
    {!controls.team.managedExternally && <Actions person={person} {...controls}/>}
  </li>
}

function Accounts(props: Controls) {
  const { team, open } = props
  const active = team.accounts.filter(person => person.active).length
  return <section className="workspace-card staff-roster">
    <div className="staff-top">
      <h2>Accounts</h2>
      {!team.managedExternally && <>
        <p>{active} of {activeStaffLimit} active</p>
        <button className="primary" disabled={atLimit(team)}
          onClick={() => open({ action: 'create', username: '', role: 'cashier' })}>
          <UserPlus size={17}/>Add account
        </button>
      </>}
    </div>
    <ul>{team.accounts.map(person => <Row key={person.username} person={person} {...props}/>)}</ul>
    {!team.managedExternally && atLimit(team) && <p>{limitWarning}</p>}
  </section>
}

function RoleGuide({ team }: Pick<Access, 'team'>) {
  return <section className="workspace-card staff-guide">
    <h2>Permissions by role</h2>
    <p>All staff can view the dashboard, check batches and print labels.</p>
    {!team.managedExternally && <p>Linked employees need assigned site duties for receipts, dispatch and shortage decisions.</p>}
    <dl>{visibleRoles(team.accounts).map(role => <div key={role}>
      <dt>{roles[role]}</dt>
      <dd>{responsibilities(role)}</dd>
    </div>)}</dl>
  </section>
}

export function Roster(props: Controls) {
  const { hasOrder, team } = props
  return <>
    {team.managedExternally ? <p className="workspace-status">{externalWarning}</p>
      : hasOrder && <p className="workspace-error">{orderWarning}</p>}
    <div className="staff-layout">
      <Accounts {...props}/>
      <RoleGuide team={team}/>
    </div>
  </>
}
