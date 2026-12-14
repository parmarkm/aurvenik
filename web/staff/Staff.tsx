import { useEffect, useState } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import { staffPrompt } from '../../shared/staffPrompt'
import { getDirectory } from '../api'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import { useStaff } from '../StaffGate'
import { AccountEditor } from './AccountEditor'
import { resolveEdit, type Access, type Edit, type Intent, type Team } from './access'
import { Roster } from './Roster'
import './staff.css'

type Refresh = (message: string) => void

function useDirectory() {
  const [team, load] = useState<Team>()
  const [failed, fail] = useState(false)
  const [message, notify] = useState('')
  const [revision, bump] = useState(0)
  function refresh(result: string) {
    load(undefined)
    fail(false)
    notify(result)
    bump(value => value + 1)
  }
  useEffect(() => {
    let current = true
    getDirectory().then(data => { if (current) load(data) })
      .catch(() => { if (current) fail(true) })
    return () => { current = false }
  }, [revision])
  return { team, failed, message, refresh }
}

function useEditor(access: Access) {
  const [editor, edit] = useState<Edit>()
  const [error, warn] = useState('')
  const [text, change] = useState('')
  function open(request: Intent) {
    const result = resolveEdit(access, request)
    if (typeof result === 'string') return warn(result)
    warn('')
    edit(result)
  }
  function submit(value: string) {
    change('')
    warn('')
    const request = staffPrompt(value)
    if (!request) return warn('Include a username and one action. Enter passwords only in the account form.')
    if (request.action !== 'open') open(request)
  }
  return { editor, close: () => edit(undefined), open, error, text, change, submit }
}

function Workspace({ refresh, ...access }: Access & { refresh: Refresh }) {
  const [visible, show] = useComposer('staff')
  const { editor, close, open, error, text, change, submit } = useEditor(access)
  const example = access.team.accounts.length ? 'Create cashier sam' : 'Create admin owner'
  return <>
    <header className="staff-top">
      <div><h1>Staff</h1><p>{access.username ? 'Manage accounts and permissions' : 'Local demo · Sign-in is off'}</p></div>
      <button className="secondary" aria-label="Refresh staff" onClick={() => refresh('')}><RefreshCw size={17}/></button>
      {!access.team.managedExternally && <button className="order-toggle" aria-expanded={visible} onClick={() => show(!visible)}>
        <Sparkles size={17}/>Staff prompt
      </button>}
    </header>
    {visible && <div className="order-ai">
      <Prompt task="staff" label="Staff instructions" placeholder={example} value={text}
        busy={false} change={change} submit={submit} action="Review request"/>
      <p>Try “{example}”. Staff prompts stay local. Only enter passwords in the account form.</p>
    </div>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <Roster {...access} open={open}/>
    {editor && <AccountEditor edit={editor} close={close} refresh={refresh}/>}
  </>
}

export function Staff({ hasOrder = false }: { hasOrder?: boolean }) {
  const { user } = useStaff()
  const { team, failed, message, refresh } = useDirectory()
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack staff-page">
    {message && <p role="status" className="workspace-status">{message}</p>}
    {team ? <Workspace team={team} username={user?.username} hasOrder={hasOrder} refresh={refresh}/> :
      failed ? <div className="workspace-fields">
        <p role="alert" className="workspace-error">Could not load staff accounts.</p>
        <button className="secondary" onClick={() => refresh('')}>Retry</button>
      </div> : <p role="status">Loading staff…</p>}
  </div></main>
}
