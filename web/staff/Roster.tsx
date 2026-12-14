import { ArrowRight, ShieldCheck, UserPlus } from 'lucide-react'
import { activeStaffLimit } from '../../shared/directory'
import { staffRoles } from '../../shared/staff'
import {
  atLimit, externalWarning, limitWarning, orderWarning, responsibilities, roles,
  type Access, type Intent, type Person,
} from './access'

type Controls = Access & { open: (intent: Intent) => void }

function SetUp({ hasOrder, open }: Controls) {
  return <section className="workspace-card staff-setup">
    <span className="staff-symbol"><ShieldCheck size={24}/></span>
    <div className="workspace-stack">
      <h2>Enable staff sign-in</h2>
      <p>Set up an administrator first. After signing in, you can give the chef and cashier separate accounts.</p>
      <p>Each person signs in to their own tools. A second account is required for night close.</p>
      <button className="primary" disabled={hasOrder} onClick={() => open({ action: 'create', username: '', role: 'admin' })}>
        Set up admin <ArrowRight size={17}/>
      </button>
    </div>
  </section>
}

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
  return <li className="staff-row">
    <div className="staff-person">
      <strong>{person.username}{person.username === controls.username && ' (you)'}</strong>
      <span>{roles[person.role]}</span>
      <span className="staff-state" data-active={person.active}>{person.active ? 'Active' : 'Inactive'}</span>
    </div>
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

function RoleGuide() {
  return <section className="workspace-card staff-guide">
    <h2>Permissions by role</h2>
    <dl>{staffRoles.map(role => <div key={role}>
      <dt>{roles[role]}</dt>
      <dd>{responsibilities[role]}</dd>
    </div>)}</dl>
  </section>
}

export function Roster(props: Controls) {
  const { hasOrder, team } = props
  return <>
    {team.managedExternally ? <p className="workspace-status">{externalWarning}</p>
      : hasOrder && <p className="workspace-error">{orderWarning}</p>}
    <div className="staff-layout">
      {team.accounts.length ? <Accounts {...props}/> : !team.managedExternally && <SetUp {...props}/>}
      <RoleGuide/>
    </div>
  </>
}
