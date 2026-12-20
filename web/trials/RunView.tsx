import { stages } from '../../shared/trials'
import { useMaterials, useTrialEdits } from './useTrialEdits'
import { tabs, type Open, type Tab, type View } from './model'
import { stamp } from './fields'
import { Chef } from './Chef'
import { Record } from './Record'
import { Compare } from './Compare'
import { Panel } from './Panel'
import { Portions } from './Portions'
import { Decision } from './Decision'
import { Fork } from './StartTrial'
import { Prepare } from './Prepare'

type Props = View & { list: () => void; tab: Tab; navigate: (value: Tab) => void; open: Open; started: (id: string) => void }

function Details({ run, client, open }: View & { open: Open }) {
  const parent = client.book.trials.runs.find(row => row.id === run.parentId)
  return <div className="workspace-stack">
    <div className="trial-line">
      <h2>{run.formula.name} · {run.sku} · {run.version}</h2>
      <span className="trial-badge">Trial · {run.decision?.outcome ?? 'Pending'}</span>
    </div>
    <div>
      <strong>Revision {run.draftRevision} · {run.stage} {stages[run.stage]} · {run.branch} · {run.load}</strong>
      <p>{run.chef} · {stamp(run.startedAt)} · Batch {run.batchId}</p>
      <p>{run.change}</p>
    </div>
    {parent && <button className="secondary" onClick={() => open(parent)}>Open parent {parent.version}</button>}
    {!run.decision && run.chef !== client.book.actor.username &&
      <p>Sign in as {run.chef} to record readings and decide the outcome.</p>}
  </div>
}

function Content({ run, client, tab, navigate, open, leave, started }: Props & { leave: () => boolean }) {
  const view = { run, client }
  switch (tab) {
    case 'chef': return <Chef view={view} leave={leave}/>
    case 'record': return <Record {...view} leave={leave}/>
    case 'compare': return <Compare {...view}/>
    case 'panel': return <Panel {...view} open={open}/>
    case 'portions': return <Portions {...view}/>
    case 'decision': return <Decision {...view} navigate={navigate}/>
    case 'fork': return <Fork {...view} started={started}/>
    case 'prepare': return <Prepare {...view} open={open}/>
  }
}

export function RunView(props: Props) {
  const { run, tab, navigate, client } = props
  const edits = useTrialEdits(client)
  useMaterials(client, run.id)
  const open: Open = (row, next) => { if (edits.leave()) props.open(row, next) }
  return <section className="trial-space workspace-card workspace-stack">
    <div className="trial-line">
      <button className="secondary" onClick={() => { if (edits.leave()) props.list() }}>All trials</button>
      {edits.dirty && <span role="status" className="trial-unsaved">Unsaved trial entries</span>}
    </div>
    <Details run={run} client={client} open={open}/>
    <nav className="trial-nav" aria-label="Trial actions">
      {(Object.keys(tabs) as Tab[]).map(id => <button className="secondary" key={id} aria-pressed={tab === id}
        onClick={() => { if (tab !== id && edits.leave()) navigate(id) }}>{tabs[id]}</button>)}
    </nav>
    {client.intent?.action === 'linkTrialIssue' && !client.intent.materials && <p>Open materials to review the prior issue and this permanent run ID.</p>}
    <button className="secondary" onClick={() => client.inventory(run.id)}>Issue or reconcile materials</button>
    <div className="trial-segment" onChange={event => {
      if ((event.target as HTMLElement).closest('form')) edits.mark()
    }}>
      <Content {...props} client={edits.client} open={open} leave={edits.leave}/>
    </div>
  </section>
}
