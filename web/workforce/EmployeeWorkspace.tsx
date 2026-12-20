import { History as Clock, KeyRound, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Workforce } from '../../shared/workforce'
import type { WorkforceIntent } from '../../shared/workforcePrompt'
import type { Panel } from './useWorkforce'
import { Editor } from './Editor'
import { start } from './draft'
import { EmployeeAccess, People } from './People'
import { History } from './History'
import './people.css'

type Props = { panel: Panel; reload: () => void }

function Tabs({ view, select }: Panel) {
  const accounts = view === 'accounts'
  const history = !accounts && view.action === 'history'
  return <nav className="people-tabs" aria-label="Staff views">
    <button aria-pressed={accounts} onClick={() => select('accounts')}><KeyRound size={16}/>Accounts</button>
    <button aria-pressed={!accounts && !history} onClick={() => select({ action: 'list' })}>
      <Users size={16}/>Employees
    </button>
    <button aria-pressed={history} onClick={() => select({ action: 'history' })}>
      <Clock size={16}/>Employee history
    </button>
  </nav>
}

type Ready = Props & { book: Workforce; intent: WorkforceIntent }

function Action({ panel, reload, book, intent }: Ready) {
  const initial = start(book, intent)
  const close = () => panel.select({ action: 'list' })
  if ('error' in initial) return <p className="workspace-error" role="alert">{initial.error}</p>
  if ('access' in initial) return <EmployeeAccess book={book} person={initial.access} close={close}/>
  return <Editor book={book} initial={initial} close={close} saved={panel.saved} reload={reload}/>
}

function EmployeeView({ panel, reload }: Props) {
  const { view, data, stale } = panel
  if (view === 'accounts') return null
  if (data === undefined) return <p>Loading employees…</p>
  if (!data || stale) return <section className="workspace-card workspace-fields">
    <p role="alert">{stale ? 'Accounts changed. Refresh staff before assigning duties.' : 'Could not load employees.'}</p>
    <button className="secondary" onClick={reload}>Reload staff</button>
  </section>
  if (!data.company) return <section className="workspace-card">
    <h2>Employees</h2><p>Record the legal company in Settings → General first. Staff accounts remain available.</p>
  </section>
  if (view.action === 'history') return <History book={data}/>
  return <>
    {view.action !== 'list' && <Action panel={panel} reload={reload} book={data} intent={view}/>}
    <People book={data} select={panel.select}/>
  </>
}

export function EmployeeWorkspace({ panel, reload, children }: Props & { children: ReactNode }) {
  return <>
    <Tabs {...panel}/>
    {panel.message && <p className="workspace-status" role="status">{panel.message}</p>}
    {panel.view === 'accounts' ? children : <EmployeeView panel={panel} reload={reload}/>}
  </>
}
