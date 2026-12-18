import { useEffect, useState } from 'react'
import { staffRoleLabels, type StaffIdentity } from '../../shared/staff'
import { Modal } from '../Modal'
import { Password } from './AccessForm'
import { switchAccount, switchOptions } from './api'
import { useCredentials } from './useCredentials'
import type { SessionActions } from './useStaffSession'

type Props = SessionActions & { user: StaffIdentity; close: () => void }

function useAccounts() {
  const [accounts, set] = useState<StaffIdentity[]>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    switchOptions().then(list => { if (active) set(list) }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [])
  return { accounts, failed }
}

function AccountPicker({ accounts }: { accounts: StaffIdentity[] }) {
  const [username, select] = useState(accounts.length === 1 ? accounts[0].username : '')
  return <>
    <label className="workspace-label">Account
      <select className="workspace-control" required name="username" autoComplete="username"
        value={username} onChange={event => select(event.target.value)}>
        <option value="" disabled>Select an account</option>
        {accounts.map(person => <option value={person.username} key={person.username}>
          {person.username} · {staffRoleLabels[person.role]}
        </option>)}
      </select>
    </label>
    <Password key={username}/>
  </>
}

export function SwitchAccount({ user, close, ...actions }: Props) {
  const { accounts, failed } = useAccounts()
  const { busy, error, submit } = useCredentials(actions, fields =>
    switchAccount(String(fields.get('username')), String(fields.get('password'))))
  return <Modal title="Switch account" close={busy ? undefined : close}>
    {failed ? <p className="workspace-error" role="alert">Could not load staff accounts. Close and try again.</p> :
      !accounts ? <p role="status">Loading accounts…</p> :
      !accounts.length ? <p>No other accounts are active. {user.role === 'admin' ?
        'Open Workspaces → Staff to add an account.' : 'Ask the owner to add an account.'}</p> :
      <form className="workspace-stack access-switch" onSubmit={submit}>
        <p>Signed in as <strong>{user.username}</strong>. Switching changes the account in all tabs of this browser.</p>
        <AccountPicker accounts={accounts}/>
        {error && <p className="workspace-error" role="alert">{error}</p>}
        <div className="actions">
          <button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Switching…' : 'Switch and continue'}</button>
        </div>
      </form>}
  </Modal>
}
