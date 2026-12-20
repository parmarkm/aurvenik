import { useState, type FormEvent } from 'react'
import type { SopRelease } from '../../shared/trials'
import { FormulaDiff } from '../formula'
import type { StudioClient } from '../studioClient'
import { Choice, entry, Field, Note, stamp } from './fields'
import { revise, type Intent } from './model'
import { Sop, status } from './Sop'

type Copy = { client: StudioClient; release: SopRelease }

function Linked({ release, client }: Copy) {
  const { review } = release
  const { runs } = client.book.trials
  const selected = runs.find(r => r.id === review.selectedId)
  const draft = client.book.drafts.findLast(d => d.formula.sku === release.sku)
  return <div className="workspace-stack">
    <h3>Supporting history</h3>
    {[review.selectedId, ...review.supportingIds].map((id, i) => {
      const r = runs.find(row => row.id === id)
      return r && <div className="trial-line" key={id}>
        <div><strong>{!i ? 'Selected' : 'Supporting'} · {r.version} · {r.stage} · {r.load}</strong>
          <p>{r.chef} · {r.batchId}</p>
        </div>
        <button className="secondary" onClick={() => client.go('trials',
          { action: 'recordObservation', sku: r.sku, version: r.version })}>Open {r.version}</button>
      </div>
    })}
    <small>Approved snapshot · {review.snapshot}</small>
    {draft && <details><summary>Compared with draft revision {draft.revision}</summary>
      <FormulaDiff before={release.formula} after={draft.formula}/>
    </details>}
    {selected && <button className="secondary" onClick={() => revise({ run: selected, client })}>Propose revision</button>}
  </div>
}

function Changes({ release: r, client }: Copy) {
  const version = (id: string) => client.book.trials.releases.find(row => row.id === id)?.version
  const w = r.withdrawal
  return <div>
    {r.supersedes && <p>Supersedes {version(r.supersedes)}</p>}
    {r.supersededBy && <p className="workspace-error">Historical copy · superseded by {version(r.supersededBy)}.</p>}
    {w && <p className="workspace-error">Withdrawn by {w.operator} · {stamp(w.at)} · {w.reason}</p>}
    {r.defects.map((d, i) => <p key={i}>Defect · {d.operator} · {stamp(d.at)} · {
      r.formula.steps.find(s => s.id === d.stepId)?.action} {d.reason}</p>)}
  </div>
}

function Report({ client, release, withdrawal }: Copy & { withdrawal?: boolean }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const reason = entry(data, 'reason')
    const releaseId = release.id
    const target = release.sku + ' · ' + release.version + ' · ' + reason
    if (withdrawal) client.confirm({ action: 'withdrawSop', releaseId, reason },
      'Withdraw ' + target + '. Block new starts without reinstating an earlier release. Existing work stays pinned.')
    else client.confirm({ action: 'reportDefect', releaseId, reason, stepId: entry(data, 'stepId') || undefined },
      'Report a defect for ' + target)
  }
  return <form className="workspace-stack" onSubmit={submit}>
    {!withdrawal && <Choice label="Affected step" name="stepId">
      <option value="">Whole procedure</option>
      {release.formula.steps.map((s, index) => <option key={s.id} value={s.id}>{index + 1}. {s.action}</option>)}
    </Choice>}
    <Note label={withdrawal ? 'Reason for withdrawal' : 'Observed defect'} name="reason" required/>
    <button className="primary" disabled={client.busy}>{withdrawal ? 'Review withdrawal' : 'Review defect'}</button>
  </form>
}

function Actions(props: Copy) {
  const { client, release } = props
  const { action } = client.intent ?? {}
  const current = !release.supersededBy && !release.withdrawal
  return <>
    <Changes {...props}/>
    <details open={action === 'getProductionHistory'}><summary>Release history</summary><Linked {...props}/></details>
    <details open={action === 'reportDefect'} key={release.defects.length}>
      <summary>Report a defect</summary><Report {...props}/>
    </details>
    {client.book.actor.role === 'admin' && current &&
      <details open={action === 'withdrawSop'}><summary>Withdraw SOP</summary><Report {...props} withdrawal/></details>}
  </>
}

function matches(r: SopRelease, intent?: Intent) {
  if (intent?.release && r.version !== intent.release) return false
  if (intent?.sku && r.sku !== intent.sku) return false
  if (intent?.action === 'withdrawSop' || intent?.action === 'renderSop') return !r.withdrawal && !r.supersededBy
  return true
}

function ReleaseList({ client, choose }: { client: StudioClient; choose: (id: string) => void }) {
  const [term, search] = useState('')
  const list = client.book.trials.releases.filter(r => matches(r, client.intent) &&
    [r.sku, r.formula.name, r.version, status(r)].join(' ').toLowerCase().includes(term.trim().toLowerCase())).reverse()
  return <>
    <h2>Production recipes</h2>
    <Field label="Find a release" type="search" value={term} onChange={e => search(e.target.value)}/>
    {!list.length && <p>No matching kitchen release. Open Trials → Final SOP to review evidence.</p>}
    {client.intent && <button className="secondary" onClick={() => client.go('production')}>Show all releases</button>}
    {list.map(r => <article className="trial-line trial-segment" key={r.id}>
      <div><h3>{r.formula.name} · {r.sku} · {r.version}</h3>
        <p>{status(r)} · {stamp(r.effectiveAt)}</p>
      </div>
      <button className="secondary" onClick={() => choose(r.id)}>Open {r.version}</button>
    </article>)}
  </>
}

export function Production(client: StudioClient) {
  const releases = client.book.trials.releases
  const [id, select] = useState(() => {
    const list = releases.filter(r => matches(r, client.intent))
    return client.intent && list.length === 1 ? list[0].id : ''
  })
  const release = releases.find(r => r.id === id)
  return <section className="trial-space workspace-card workspace-stack">
    {!release ? <ReleaseList client={client} choose={select}/> : <>
      <button className="secondary" onClick={() => client.go('production')}>All releases</button>
      <Actions client={client} release={release}/>
      <Sop client={client} release={release}/>
    </>}
  </section>
}
