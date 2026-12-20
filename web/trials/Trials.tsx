import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import type { StudioClient } from '../studioClient'
import { stages, type TrialRun } from '../../shared/trials'
import { Choice, Field, stamp } from './fields'
import { firstRun, initialTab, matches, tabs, trialDate, type Intent, type Open } from './model'
import { RunView } from './RunView'
import { StartTrial } from './StartTrial'

type Filters = { query: string; stage: string; date: string; outcome: string }
const empty: Filters = { query: '', stage: '', date: '', outcome: '' }

function filter(run: TrialRun, { query, stage, date, outcome }: Filters) {
  const words = [run.formula.name, run.formula.productId, run.chef, run.version, run.batchId, run.sku]
  return (!stage || run.stage === stage) && (!date || trialDate(run.startedAt) === date)
    && (!outcome || (run.decision?.outcome ?? 'Pending') === outcome)
    && query.toLowerCase().trim().split(/\s+/).every(term => words.join(' ').toLowerCase().includes(term))
}

function Search({ value, set }: { value: Filters; set: (filters: Filters) => void }) {
  return <div className="trial-fields">
    <Field label="Product, SKU, chef or batch" type="search" value={value.query}
      onChange={e => set({ ...value, query: e.target.value })}/>
    <Choice label="Stage" value={value.stage} onChange={e => set({ ...value, stage: e.target.value })}>
      <option value="">All stages</option>
      {Object.entries(stages).map(([id, name]) => <option key={id} value={id}>{id} · {name}</option>)}
    </Choice>
    <Field label="Started on (IST)" type="date" value={value.date}
      onChange={e => set({ ...value, date: e.target.value })}/>
    <Choice label="Decision" value={value.outcome} onChange={e => set({ ...value, outcome: e.target.value })}>
      <option value="">All decisions</option>
      {['Pending', 'Pass', 'Revise', 'Hold', 'Reject', 'Abandon'].map(item => <option key={item}>{item}</option>)}
    </Choice>
  </div>
}

function TrialRow({ run, open, tab }: { run: TrialRun; open: Open; tab: ReturnType<typeof initialTab> }) {
  return <article className="trial-line trial-segment">
    <div>
      <h3>{run.formula.name} · {run.version}</h3>
      <p>{run.sku} · Revision {run.draftRevision} · {run.stage} {stages[run.stage]} · {run.branch}</p>
      <small>{run.chef} · {stamp(run.startedAt)} · Batch {run.batchId}</small>
    </div>
    <div className="trial-nav">
      <span className="trial-badge" data-alert={!!run.decision && run.decision.outcome !== 'Pass'}>
        {run.decision?.outcome ?? 'Pending'}
      </span>
      <button className="secondary" onClick={() => open(run, tab)}>
        {tab === 'chef' ? 'Open ' + run.version : tabs[tab]}<ChevronRight size={16}/>
      </button>
    </div>
  </article>
}

function Scope({ intent, clear }: { intent: Intent; clear: () => void }) {
  const scope = [intent.sku, intent.productId, intent.version, intent.section,
    intent.action === 'linkTrialIssue' && 'Open materials to match a prior issue'].filter(Boolean)
  return <div className="trial-line workspace-status">
    <span>Choose a batch for {tabs[initialTab(intent)]}{scope.length > 0 && ' · ' + scope.join(' · ')}</span>
    <button className="secondary" onClick={clear}>Show all trials</button>
  </div>
}

export function Trials(client: StudioClient) {
  const { book: { trials: { runs } }, intent } = client
  const [id, select] = useState(() => firstRun(runs, intent))
  const [start, create] = useState(intent?.action === 'startTrial')
  const [tab, navigate] = useState(initialTab(intent))
  const [filters, set] = useState(empty)
  const [scope, narrow] = useState(intent)
  const run = runs.find(row => row.id === id)
  const open: Open = (row, next = 'chef') => { select(row.id); navigate(next) }
  const list = () => { select(undefined); create(false); narrow(undefined) }
  const visible = runs.filter(item => matches(item, scope) && filter(item, filters)).reverse()
  function started(saved: string) { select(saved); navigate('chef'); create(false) }
  if (start) return <StartTrial client={client} close={list} started={started}/>
  if (run) return <RunView key={run.id} {...{ client, run, list, tab, navigate, open, started }}/>
  return <section className="trial-space workspace-card workspace-stack">
    <div className="trial-line"><h2>Trials</h2>
      <button className="primary" onClick={() => create(true)}><Plus size={18}/>Start trial</button>
    </div>
    {scope && <Scope intent={scope} clear={list}/>}
    <Search value={filters} set={set}/>
    {!visible.length && <p>{runs.length ? 'No matching trials. Check the filters and site.' : 'Save a recipe draft to start a trial.'}</p>}
    {visible.map(row => <TrialRow key={row.id} run={row} open={open} tab={initialTab(scope)}/>)}
  </section>
}
