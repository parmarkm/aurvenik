import { useState, type FormEvent } from 'react'
import { trialBlockers, type Formula } from '../../shared/formula'
import { stages, type Stage, type TrialRun } from '../../shared/trials'
import type { Draft } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import { FormulaDiff, FormulaSummary } from '../formula'
import { Choice, entry, Field, Missing, Note } from './fields'
import { revise } from './model'

type Start = { client: StudioClient; close: () => void; started: (id: string) => void }
type Source = { formula: Formula; parent?: TrialRun; draft?: Draft }
type Props = Source & Pick<Start, 'client' | 'started'>

function Purpose({ stage, set }: { stage: Stage; set: (value: Stage) => void }) {
  return <Choice label="Purpose" value={stage} onChange={e => set(e.target.value as Stage)}>
    {Object.entries(stages).map(([id, name]) => <option value={id} key={id}>{id} · {name}</option>)}
  </Choice>
}

function StageOptions({ stage, formula, parent }: Source & { stage: Stage }) {
  const first = stage === 'T06' ? formula.loads.at(-1) : parent?.load
  return <>
    <Choice label="Test load" name="load" key={stage} required defaultValue={first}>
      {formula.loads.map((load, i) => <option key={load} disabled={stage === 'T06' && i !== formula.loads.length - 1}>{load}</option>)}
    </Choice>
    <Choice label="Branch" name="branch" key={'branch' + stage} defaultValue={stage === 'T01' ? 'A' : parent?.branch}>
      <option>A</option><option disabled={stage === 'T01'}>B</option>
    </Choice>
    {stage === 'T03' && <Field label="Comparison ID for both batches" name="comparisonId" required/>}
  </>
}

function submitTrial(props: Props, stage: Stage, event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const { client, draft, parent, formula, started } = props
  const data = new FormData(event.currentTarget)
  const branch = entry(data, 'branch') === 'A' ? 'A' as const : 'B' as const
  const options = {
    stage, branch, load: entry(data, 'load'), change: entry(data, 'change'),
    comparisonId: entry(data, 'comparisonId') || undefined,
  }
  const from = parent ? ' from ' + parent.version : ''
  const summary = 'Start ' + stage + ' ' + branch + ' for ' + formula.sku + from +
    ' · ' + options.load + '. Freeze these targets in a new batch with blank readings. ' + options.change
  if (draft) client.confirm({ action: 'startTrial', draftId: draft.id, draftRevision: draft.revision,
    parentId: parent?.id, ...options }, summary, saved => started(saved.id))
  else if (parent) client.confirm({ action: 'forkTrial', parentId: parent.id, ...options }, summary, saved => started(saved.id))
}

function StartForm(props: Props) {
  const { formula, parent, client, draft } = props
  const [stage, set] = useState<Stage>(client.intent?.stage ?? (parent ? parent.stage : 'T01'))
  const reasons = trialBlockers(formula)
  return <form className="workspace-stack" onSubmit={e => submitTrial(props, stage, e)}>
    <strong>{formula.name} · {formula.sku} · Chef {client.book.actor.username}</strong>
    <div className="trial-fields">
      <Purpose stage={stage} set={set}/>
      <StageOptions {...props} stage={stage}/>
    </div>
    <Note label="Single change or purpose" name="change" initial={draft?.reason ?? parent?.decision?.next} required/>
    {stage === 'T07' && <p>Use a different chef’s login. Record questions against the exact step and repeat without coaching.</p>}
    {stage === 'T02' && <p>Use a revised draft with one process change against its parent trial.</p>}
    {parent && <><h3>Compared with {parent.version}</h3><FormulaDiff before={parent.formula} after={formula}/></>}
    <details><summary>Review targets to freeze</summary><FormulaSummary formula={formula}/></details>
    <Missing title="Complete the draft before starting" reasons={reasons}/>
    <button className="primary" disabled={client.busy || reasons.length > 0}>Review trial</button>
  </form>
}

export function Fork({ client, run, started }: Omit<Start, 'close'> & { run: TrialRun }) {
  return <section className="workspace-stack">
    <div className="trial-line"><h3>Repeat {run.version}</h3>
      <button className="secondary" onClick={() => revise({ client, run })}>Edit a copy as draft</button>
    </div>
    <p>Repeat the frozen targets or edit a copy first. Actual readings, evidence and signatures stay with this batch.</p>
    <StartForm client={client} parent={run} formula={run.formula} started={started}/>
  </section>
}

export function StartTrial({ client, close, started }: Start) {
  const { drafts, trials } = client.book
  const [id, select] = useState(() => drafts.findLast(d => d.formula.sku === client.intent?.sku)?.id || '')
  const draft = drafts.find(d => d.id === id)
  const parent = trials.runs.find(row => row.id === draft?.parentTrialId)
  return <section className="trial-space workspace-stack workspace-card">
    <div className="trial-line"><h2>Start trial</h2>
      <button className="secondary" onClick={close}>Back to trials</button>
    </div>
    <Choice label="Recipe draft" value={id} onChange={e => select(e.target.value)}>
      <option value="">Choose a variant</option>
      {drafts.map(d => <option key={d.id} value={d.id}>
        {d.formula.sku} · {d.formula.name} · Revision {d.revision}
      </option>)}
    </Choice>
    {!draft && <button className="secondary" onClick={() => client.go('library')}>Open recipe library</button>}
    {draft && <StartForm key={id} {...{ client, draft, parent, started }} formula={draft.formula}/>}
  </section>
}
