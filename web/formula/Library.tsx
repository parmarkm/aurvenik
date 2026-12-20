import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { fromLegacy, trialBlockers } from '../../shared/formula'
import type { Draft } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import { Editor } from './Editor'
import { Choice } from './Fields'
import { amount, FormulaDiff } from './FormulaSummary'
import { candidates, latest, manual, matches, prepare, resume, scannedSku, variant, type Seed } from './model'
import { Photo } from './Photos'
import './formula.css'

type Props = { client: StudioClient; open: (seed: Seed) => void }

function Legacy({ client, open }: Props) {
  return <details className="workspace-card">
    <summary className="workspace-disclosure">Menu recipes · read-only copies ({client.legacy.length})</summary>
    {client.legacy.map(recipe => <article className="formula-row" key={recipe.productId}>
      <b>{recipe.name} · Revision {recipe.revision}</b>
      <p>{recipe.ingredients.map(i => i.name + ' ' + i.grams + ' g').join(' · ')}</p>
      <button className="secondary" onClick={() => open({
        formula: fromLegacy(recipe, '', recipe.name), legacyId: recipe.productId, legacyRevision: recipe.revision,
        reason: 'Reviewed menu recipe · ' + recipe.name + ' revision ' + recipe.revision,
      })}>Copy as draft</button>
    </article>)}
  </details>
}

function History({ client, draft }: { client: StudioClient; draft: Draft }) {
  const rows = client.book.drafts.filter(d => d.formula.sku === draft.formula.sku)
  if (rows.length < 2) return null
  return <details>
    <summary className="workspace-disclosure">Revision history ({rows.length})</summary>
    {rows.toReversed().map(d => <details key={d.id}>
      <summary>r{d.revision} · {d.actor} · {d.reason} · {d.at.slice(0, 10)}</summary>
      {d !== draft && <FormulaDiff before={d.formula} after={draft.formula}/>}
    </details>)}
  </details>
}

function Card({ client, draft, open }: Props & { draft: Draft }) {
  const { formula: f } = draft
  const { sku } = f
  const [photos, keep] = useState(false)
  const issues = trialBlockers(f)
  const last = client.book.trials.runs.findLast(r => r.sku === sku)
  const current = client.book.trials.releases.findLast(r => r.sku === sku && !r.withdrawal && !r.supersededBy)
  return <article className="formula-card workspace-stack">
    <h3>{f.name} · {sku}</h3>
    <p>Draft r{draft.revision} · {f.productId} {f.diet} · {amount(f.unitMg)} · {draft.actor}</p>
    {f.photos[0] && <Photo client={client} id={f.photos[0]}/>}
    <p>{last ? last.version + ' · ' + last.stage + ' · ' + (last.decision?.outcome ?? 'Open') : 'No trials'} · {current?.version ?? 'No kitchen SOP'}</p>
    {issues.length > 0 && <p>{issues[0]}</p>}
    <div className="workspace-fields">
      <button className="primary" onClick={() => open(resume(draft))}>Open draft</button>
      <button className="secondary" disabled={!!issues.length} onClick={() => client.go('trials', { action: 'startTrial', sku })}>Start trial</button>
      <button className="secondary" onClick={() => client.go('trials', { action: 'recordObservation', sku })}>View trials</button>
      {current && <button className="secondary" onClick={() => client.go('production', { action: 'renderSop', sku })}>Open final SOP</button>}
    </div>
    <div className="workspace-fields"><button className="secondary" onClick={() => open(variant(draft, photos))}>Copy as variant</button>
      <label><input type="checkbox" checked={photos} onChange={e => keep(e.target.checked)}/> Include photos</label></div>
    <History client={client} draft={draft}/>
  </article>
}

type Search = { query: string; set: (value: string) => void; rows: Draft[]; open: Props['open'] }

function SearchBox({ query, set, rows, open }: Search) {
  return <label className="workspace-label">Name, ID, SKU, range, diet or ingredient
    <input className="workspace-control" placeholder="Search or scan Code 128" value={query}
      onChange={e => set(e.target.value)} onKeyDown={e => {
        if (e.key !== 'Enter') return
        const match = rows.find(row => row.formula.sku === scannedSku(query))
        if (match) open(resume(match))
      }}/>
  </label>
}

function Catalog({ client, open }: Props) {
  const [query, search] = useState('')
  const [stage, filter] = useState('')
  const [size, select] = useState('')
  const rows = latest(client.book.drafts)
  const visible = rows.filter(({ formula: f }) =>
    matches(f, query) && (!size || amount(f.unitMg) === size) && (!stage || (stage === 'Incomplete' ?
      trialBlockers(f).length : client.book.trials.runs.some(r => r.sku === f.sku && r.stage === stage))))
  return <section className="workspace-card workspace-stack">
    <div className="workspace-fields">
      <button className="primary" onClick={() => open(manual(client))}><Plus size={18}/>New recipe</button>
      <SearchBox query={query} set={search} rows={visible} open={open}/>
      <Choice label="Size" value={size} set={select}><option value="">All sizes</option>
        {Array.from(new Set(rows.map(d => amount(d.formula.unitMg)))).map(n => <option key={n}>{n}</option>)}
      </Choice>
      <Choice label="Progress" value={stage} set={filter}><option value="">All drafts</option><option>Incomplete</option>
        {Array.from(new Set(client.book.trials.runs.map(r => r.stage))).map(s => <option key={s}>{s}</option>)}
      </Choice>
    </div>
    {!visible.length && <p>{rows.length ? 'No matching drafts.' : 'Start a private draft or copy a recipe below.'}</p>}
    <div className="formula-list">{visible.map(draft => <Card key={draft.id} client={client} draft={draft} open={open}/>)}</div>
  </section>
}

function SelectDraft({ client, open }: Props) {
  if (!client.intent || client.intent.action === 'getReference') return null
  const choices = candidates(client)
  return <section className="workspace-card workspace-stack">
    <h3>Which variant?</h3>
    <p>Select a saved draft or open a reference. For a different size or diet, start a new recipe.</p>
    <div className="workspace-fields">{choices.map(d => <button className="secondary" key={d.id} onClick={() => open(resume(d))}>
      {d.formula.name} · {d.formula.sku} · {d.formula.diet} · {amount(d.formula.unitMg)}
    </button>)}</div>
  </section>
}

export function Library(client: StudioClient) {
  const [entry, select] = useState(() => ({ seed: prepare(client), key: 0 }))
  const previous = useRef(client.intent)
  function open(seed?: Seed) { select(state => ({ seed, key: state.key + 1 })) }
  useEffect(() => {
    if (previous.current === client.intent) return
    previous.current = client.intent
    if (!entry.seed) open(prepare(client))
  }, [entry.seed, client])
  if (entry.seed) return <Editor key={entry.key} client={client} seed={entry.seed} switchDraft={open}
    close={() => client.go('library')}/>
  return <div className="workspace-stack formula">
    <SelectDraft client={client} open={open}/>
    <Catalog client={client} open={open}/>
    <Legacy client={client} open={open}/>
  </div>
}
