import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { directoryUsername } from '../../shared/directory'
import { ApiError, staffSignIn } from '../api'
import { newId } from '../operation'
import { setupOwner } from './api'
import { Credentials } from './Credentials'
import { useCredentials } from './useCredentials'
import type { SessionActions } from './useStaffSession'

async function authenticate(fields: FormData, setup: boolean, operationId: string) {
  const username = String(fields.get('username')).trim()
  const password = String(fields.get('password'))
  if (!setup) return staffSignIn(username, password)
  if (!directoryUsername.safeParse(username).success) {
    throw new ApiError('Choose a valid username for the owner.', 400)
  }
  if (password !== fields.get('repeat')) throw new ApiError('The passwords must match.', 400)
  return setupOwner(operationId, username, password)
}

export function Password() {
  return <label className="workspace-label">Password
    <input className="workspace-control" name="password" type="password"
      required maxLength={256} autoComplete="current-password"/>
  </label>
}

function Wordmark() {
  return <span className="brand"><img src="/brand.svg" alt=""/>Aurvenik</span>
}

export function LocalSetup({ refresh }: Pick<SessionActions, 'refresh'>) {
  return <main className="staff-access">
    <div className="workspace-card workspace-stack access-form">
      <div className="access-intro">
        <Wordmark/>
        <h1>Owner setup required</h1>
        <p>Open Aurvenik on the counter computer using its localhost address to create the owner account.
          Then check again here to sign in.</p>
      </div>
      <button className="primary" onClick={() => void refresh(true)}>Check again</button>
    </div>
  </main>
}

function Introduction({ setup }: { setup: boolean }) {
  return <div className="access-intro">
    <Wordmark/>
    <h1>{setup ? 'Set up your counter' : 'Staff sign-in'}</h1>
    {setup && <p>Create your owner account for full access. Then open <strong>Workspaces → Staff</strong> to
      add your team and assign roles.</p>}
  </div>
}

export function AccessForm({ setup, ...actions }: SessionActions & { setup: boolean }) {
  const [id] = useState(newId)
  const { submit, busy, error } = useCredentials(actions, fields => authenticate(fields, setup, id))
  return <main className="staff-access">
    <form className="workspace-card workspace-stack access-form" onSubmit={submit}>
      <Introduction setup={setup}/>
      <label className="workspace-label">Username
        <input className="workspace-control" name="username" autoComplete="username" autoCapitalize="none"
          spellCheck={false} required maxLength={48} aria-describedby={setup ? 'access-username' : undefined}/>
      </label>
      {setup && <p id="access-username">Start with a lowercase letter or number. Dots, underscores and hyphens are allowed.</p>}
      {setup ? <Credentials/> : <Password/>}
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? 'Please wait…' : setup ? 'Create owner account' : 'Sign in'}<ArrowRight size={18}/>
      </button>
    </form>
  </main>
}
