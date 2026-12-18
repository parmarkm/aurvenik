import { useState, type FormEvent } from 'react'
import { ArrowLeftRight, LogOut, UserRound } from 'lucide-react'
import { staffRoleLabels, type StaffIdentity } from '../../shared/staff'
import { staffSignOut } from '../api'
import { Modal } from '../Modal'
import { SwitchAccount } from './SwitchAccount'
import { useCredentials } from './useCredentials'
import type { SessionActions } from './useStaffSession'

type Props = SessionActions & { user: StaffIdentity; blocked: string }

function CurrentAccount({ user }: { user: StaffIdentity }) {
  const name = user.username + ' · ' + staffRoleLabels[user.role]
  return <span className="staff-current" title={name}>
    <UserRound size={15}/><strong>{user.username}</strong> · {staffRoleLabels[user.role]}
  </span>
}

export function StaffBar({ user, blocked, ...actions }: Props) {
  const [switching, show] = useState(false)
  const { submit, error, busy } = useCredentials(actions, staffSignOut)
  function leave(event: FormEvent<HTMLFormElement>) {
    if (blocked && !window.confirm('Sign out now? Unsaved changes may be lost.')) return event.preventDefault()
    void submit(event)
  }
  const close = () => show(false)
  return <>
    <form className="staff-bar" onSubmit={leave}>
      <CurrentAccount user={user}/>
      <button type="button" disabled={busy} onClick={() => show(true)}>
        <ArrowLeftRight size={15}/>Switch account
      </button>
      <button disabled={busy}><LogOut size={15}/>{busy ? 'Signing out…' : 'Sign out'}</button>
    </form>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {switching && (blocked ? <Modal title="Switch account" close={close}>
      <p>{blocked}</p>
      <button className="primary" onClick={close}>Go back</button>
    </Modal> : <SwitchAccount user={user} close={close} {...actions}/>)}
  </>
}
