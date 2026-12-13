import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { hasStaffPermission, type StaffPermission, type StaffSession } from '../shared/staff'
import { selectStaffStorage } from './staff-storage'
import { ApiError, staffSession, staffSignIn, staffSignOut } from './api'

const Staff = createContext<StaffSession>({ required: false })

export function useStaff() {
  return useContext(Staff)
}

export function usePermission(permission: StaffPermission) {
  const { required, user } = useStaff()
  return !required || (!!user && hasStaffPermission(user.role, permission))
}

function SignIn({ enter }: { enter: (session: StaffSession) => void }) {
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    wait(true)
    warn('')
    try { enter(await staffSignIn(String(fields.get('username')), String(fields.get('password')))) }
    catch (err) { warn(err instanceof ApiError ? err.message : 'Could not reach Aurvenik.') }
    finally { wait(false) }
  }
  return <form className="staff-card" onSubmit={submit}>
    <h1>Staff sign-in</h1>
    <label>Username<input name="username" autoComplete="username" required maxLength={48}/></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
  </form>
}

function StaffBar({ session, leave }: { session: StaffSession; leave: (session: StaffSession) => void }) {
  const [error, warn] = useState(false)
  const user = session.user!
  return <div className="staff-bar">
    <span>{user.username} · {user.role}</span>
    <button onClick={() => { staffSignOut().then(leave).catch(() => warn(true)) }}>Sign out</button>
    {error && <span role="alert">Could not sign out. Try again.</span>}
  </div>
}

export function StaffGate({ children }: { children: ReactNode }) {
  const [session, set] = useState<StaffSession>()
  const [failed, fail] = useState(false)
  function activate(next: StaffSession) {
    selectStaffStorage(next.user?.username)
    set(next)
  }
  function load() {
    fail(false)
    staffSession().then(activate).catch(() => fail(true))
  }
  useEffect(() => {
    load()
    const expired = () => activate({ required: true })
    window.addEventListener('aurvenik:sign-in-required', expired)
    return () => window.removeEventListener('aurvenik:sign-in-required', expired)
  }, [])
  if (failed) return <main className="staff-card"><p role="alert">Could not check staff access.</p>
    <button className="secondary" onClick={load}>Try again</button></main>
  if (!session) return <p className="m-auto" role="status">Checking staff access…</p>
  if (session.required && !session.user) return <SignIn enter={activate}/>
  return <Staff.Provider value={session}>
    {session.user && <StaffBar session={session} leave={activate}/>}
    {children}
  </Staff.Provider>
}
