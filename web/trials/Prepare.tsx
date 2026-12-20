import { useState } from 'react'
import { prepareSop, type SopInput, type SopRelease, type SopReview, type TrialRun } from '../../shared/trials'
import { FormulaDiff } from '../formula'
import { Check, Choice, Missing } from './fields'
import { canReview, runLabel, type Open, type View } from './model'
import { Photo } from './Photos'
import { Instructions } from './Sop'
import { Actuals } from './Compare'
import { SignOff } from './SignOff'

type Props = View & { open: Open }
type Candidate = Props & { prior?: SopRelease; latest?: SopReview }
type Editor = Candidate & { input: SopInput; set: (value: SopInput) => void }

function initial({ run, latest, prior }: Candidate): SopInput {
  const pending = latest?.selectedId === run.id && !latest.approvedId ? latest : undefined
  return {
    selectedId: run.id, supportingIds: pending?.supportingIds ?? ['', ''], approvedPhotos: pending?.approvedPhotos ?? [],
    source: pending?.source ?? 'tested', notes: pending?.notes ?? '', attachmentId: pending?.attachmentId,
    reviewRevision: latest?.revision ?? 0, productionRevision: prior?.revision ?? 0,
  }
}

function Support({ client, run, input, set }: Editor) {
  const runs = client.book.trials.runs.filter(r => r.sku === run.sku && r.id !== run.id)
  function select(index: number, id: string) {
    const supportingIds = input.supportingIds.map((value, i) => i === index ? id : value)
    const allowed = client.book.evidence.filter(e => e.runId && [run.id, ...supportingIds].includes(e.runId))
    set({ ...input, supportingIds, approvedPhotos: input.approvedPhotos.filter(key => allowed.some(e => e.id === key)) })
  }
  return <div className="trial-fields">
    {input.supportingIds.map((id, index) => <Choice key={index} label={'Supporting trial ' + (index + 1)}
      value={id} onChange={e => select(index, e.target.value)}>
      <option value="">Choose a batch</option>
      {runs.map(r => <option key={r.id} value={r.id} disabled={id !== r.id && input.supportingIds.includes(r.id)}>
        {runLabel(r)} · {r.load}
      </option>)}
    </Choice>)}
  </div>
}

function Source({ client, input, set }: Editor) {
  const originals = client.book.evidence.filter(e => !e.runId && e.type === 'application/pdf')
  return <>
    <Choice label="SOP source" value={input.source}
      onChange={e => set({ ...input, source: e.target.value as SopInput['source'], attachmentId: undefined })}>
      <option value="tested">Build from tested steps</option>
      <option value="manual">Write SOP</option>
      <option value="attachment">Attach existing SOP</option>
    </Choice>
    {input.source === 'attachment' && <>
      <Choice label="Existing SOP" value={input.attachmentId ?? ''} onChange={e => set({ ...input, attachmentId: e.target.value })}>
        <option value="">Choose the verified original</option>
        {originals.map(e => <option key={e.id} value={e.id}>{e.caption} · {e.at}</option>)}
      </Choice>
      {input.attachmentId && <Photo client={client} id={input.attachmentId}/>}
      <button className="secondary" type="button" onClick={() => client.attach({}, id => set({ ...input, attachmentId: id }))}>
        Upload existing PDF
      </button>
    </>}
    <label className="workspace-label">Instructions, warnings and reconciliation with the tested steps
      <textarea className="workspace-control" rows={6} maxLength={4000} value={input.notes}
        onChange={e => set({ ...input, notes: e.target.value })}/>
    </label>
  </>
}

function Evidence({ client, input, set, runs }: Editor & { runs: TrialRun[] }) {
  const approved = input.approvedPhotos
  const photos = client.book.evidence.filter(e => e.type.startsWith('image/') && runs.some(r => r.id === e.runId))
  return <div className="workspace-stack">
    <h3>Approved examples</h3>
    <p>Choose successful views only. Each batch needs distinct top, side and cut photos with ruler and batch ID.</p>
    <div className="trial-photos">
      {photos.map(({ id, runId, caption }) => <div key={id}>
        <Photo client={client} id={id}/>
        <Check label={runs.find(r => r.id === runId)?.version + ' · ' + caption} checked={approved.includes(id)}
          onChange={e => set({ ...input, approvedPhotos: e.target.checked ? [...approved, id] : approved.filter(x => x !== id) })}/>
      </div>)}
    </div>
  </div>
}

function Proposal(props: Editor) {
  const { run, client, input, open } = props
  const { trials, evidence } = client.book
  const blockers = prepareSop(trials, input, evidence)
  const runs = [run, ...trials.runs.filter(r => input.supportingIds.includes(r.id))]
  const summary = 'Prepare ' + run.sku + ' · ' + runs.map(r => r.version).join(' + ') + '. Replace any pending signatures.'
  return <form className="workspace-stack" onSubmit={e => {
    e.preventDefault()
    client.confirm({ action: 'prepareSop', ...input }, summary)
  }}>
    <h3>Selected trial · {runLabel(run)}</h3>
    <Support {...props}/>
    <div className="trial-nav">{runs.slice(1).map(r =>
      <button type="button" className="secondary" key={r.id} onClick={() => open(r)}>Inspect {r.version}</button>)}</div>
    <details><summary>Compare actuals against the selected targets</summary><Actuals runs={runs}/></details>
    <Source {...props}/>
    <Evidence {...props} runs={runs}/>
    <details><summary>Preview kitchen instructions</summary><Instructions {...props} review={input}/></details>
    <Missing title="Before kitchen approval" reasons={blockers}/>
    <p>Changed targets need a new candidate and repeat evidence. Preparing again replaces pending signatures.</p>
    <button className="primary" disabled={client.busy || !!blockers.length || !canReview(client)}>Review proposed SOP</button>
  </form>
}

function Editor(props: Candidate) {
  const [input, set] = useState(() => initial(props))
  const [edit, change] = useState(false)
  const { latest, run, prior } = props
  return <div className="workspace-stack">
    {prior && <details><summary>Changes from {prior.version}</summary>
      <FormulaDiff before={prior.formula} after={run.formula}/>
    </details>}
    {latest && !edit && latest.selectedId === run.id && !latest.approvedId
      ? <SignOff {...props} review={latest} edit={() => change(true)}/>
      : <Proposal {...props} input={input} set={set}/>}
  </div>
}

export function Prepare(props: Props) {
  const { client, run } = props
  const { reviews, releases } = client.book.trials
  const latest = reviews.findLast(r => r.sku === run.sku)
  const prior = releases.findLast(r => r.sku === run.sku)
  return <Editor key={latest?.revision} {...props} prior={prior} latest={latest}/>
}
