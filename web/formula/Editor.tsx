import { useState } from 'react'
import { formulaDiff, formulaSchema, trialBlockers, type Formula } from '../../shared/formula'
import type { StudioClient } from '../studioClient'
import { Text } from './Fields'
import { FormulaDiff, FormulaSummary } from './FormulaSummary'
import { Estimate, Ingredients } from './Ingredients'
import { Method } from './Method'
import { openingPane, panes, saveIssue, type Pane, type Seed } from './model'
import { Overview, type FormProps } from './Overview'
import { Photo } from './Photos'
import { Equipment } from './Programme'
import { useDraftNavigation } from './useDraftNavigation'

type Props = { seed: Seed; client: StudioClient; close: () => void; switchDraft: (seed?: Seed) => void }
const screens = { Ingredients, 'Check pick': Estimate, Method, Programme: Equipment }

function Body({ pane, pinned, ...props }: FormProps & { pane: Pane; pinned: boolean }) {
  if (pane === 'Overview') return <Overview {...props} pinned={pinned}/>
  if (pane === 'Chef view') {
    const issue = saveIssue(props.formula, 'Preview')
    return issue ? <p role="alert" className="workspace-error">{issue}</p>
      : <FormulaSummary formula={props.formula} renderPhoto={id => <Photo client={props.client} id={id}/>}/>
  }
  const Screen = screens[pane]
  return <Screen {...props}/>
}

function Checks({ f, go }: { f: Formula; go: (pane: Pane) => void }) {
  const blockers = trialBlockers(f)
  const fields = ['allergens', 'geometry', 'design', 'finish', 'acceptance', 'packing', 'holding', 'dispatch'] as const
  const missing = fields.filter(key => !f[key])
  return <details className="formula-row">
    <summary>Readiness · {blockers.length ? blockers.length + ' trial checks open' : 'Ready for trial review'}</summary>
    <b>Before trial</b>
    {blockers.map((message, i) => <button key={i} className="workspace-disclosure" onClick={() =>
      go(/material|quantity|ingredient/i.test(message) ? 'Ingredients' : /method|step/i.test(message) ? 'Method' :
        /heating|stage|proof|machine/i.test(message) ? 'Programme' : 'Overview')}>{message}</button>)}
    <p>Before tasting · verify lots, diet, separation, time, temperature and safety clearance in each trial.</p>
    <p>Before approval · three signed qualifying runs, including full load and an independent repeat. Include top, side and cut views.</p>
    {!!missing.length && <button className="workspace-disclosure" onClick={() => go('Overview')}>Complete {missing.join(', ')}</button>}
    {f.steps.some(s => !s.endpoint || !s.check || !s.correction) &&
      <button className="workspace-disclosure" onClick={() => go('Method')}>Add endpoints, checks and corrections</button>}
    <p>Before sale · separate menu and stock review required. This workspace cannot activate sales.</p>
  </details>
}

function useEditor({ seed, client, close, switchDraft }: Props) {
  const [formula, set] = useState(seed.formula)
  const [reason, explain] = useState(seed.reason)
  const [error, warn] = useState('')
  const [pane, go] = useState<Pane>(() => openingPane(client))
  const saved = useDraftNavigation({ client, formula, seed, reason, go, close, switchDraft })
  const current = client.book.drafts.findLast(d => d.formula.sku === formula.sku)
  const [expected, accept] = useState(seed.formula.sku ? current?.revision ?? 0 : 0)
  const stale = (current?.revision ?? 0) !== expected
  function update(fields: Partial<Formula>) {
    set(old => ({ ...old, ...fields }))
    warn('')
  }
  function review() {
    const issue = saveIssue(formula, reason)
    if (issue) return warn(issue)
    const action = pane === 'Programme' ? 'saveProgramme' : 'saveDraft'
    const changes = expected ? formulaDiff(seed.formula, formula).length + ' differences from the source' : 'New variant'
    const summary = [formula.name, formula.sku, 'Revision ' + (expected + 1), changes, reason].join(' · ')
    client.confirm({ ...seed, action, formula: formulaSchema.parse(formula), expected, reason }, summary, saved)
  }
  return { formula, update, pane, go, reason, explain, review, error, current, expected, accept, stale }
}

function Review({ flow, seed, client, close }: Props & { flow: ReturnType<typeof useEditor> }) {
  const { formula, pane, current, stale, expected } = flow
  const parent = client.book.trials.runs.find(r => r.id === seed.parentTrialId)
  const origin = parent?.formula ?? current?.formula
  return <>
    {origin && <details open={!!parent || stale} className="formula-row">
      <summary>Changes from {parent?.version ?? 'draft r' + expected}</summary>
      <FormulaDiff before={origin} after={formula}/>
    </details>}
    {stale && !seed.formula.sku && <p className="workspace-error">This SKU already exists. Choose a different code.</p>}
    {stale && seed.formula.sku && current && <section className="workspace-stack">
      <p role="alert" className="workspace-error">This SKU has a newer revision. Compare your work before saving.</p>
      <FormulaDiff before={current.formula} after={formula}/>
      <button className="secondary" onClick={() => flow.accept(current.revision)}>Use revision {current.revision} as baseline</button>
    </section>}
    <Text label="Change reason" value={flow.reason} set={flow.explain}/>
    {flow.error && <p role="alert" className="workspace-error">{flow.error}</p>}
    <div className="workspace-fields">
      <button className="primary" disabled={client.busy || stale} onClick={flow.review}>
        {pane === 'Programme' ? 'Save programme' : 'Save draft'}
      </button>
      <button className="secondary" disabled={client.busy} onClick={close}>Cancel edit</button>
    </div>
  </>
}

export function Editor(props: Props) {
  const { seed, client } = props
  const flow = useEditor(props)
  const { formula, update, pane, go } = flow
  return <div className="workspace-stack formula">
    <section className="workspace-card workspace-stack">
      <h2>Draft · {formula.name || 'New recipe'} · {formula.sku || 'No SKU'} · r{flow.expected + 1}</h2>
      {seed.legacyId && <p>Copied from menu recipe {seed.legacyId} · revision {seed.legacyRevision}</p>}
      <nav className="workspace-fields" aria-label="Draft sections">
        {panes.map(p => <button key={p} className={p === pane ? 'primary' : 'secondary'} aria-pressed={p === pane}
          onClick={() => go(p)}>{p}</button>)}
      </nav>
      <Checks f={formula} go={go}/>
    </section>
    <fieldset disabled={client.busy} className="workspace-card workspace-stack">
      <Body {...{ client, pane, formula, update }} pinned={!!seed.formula.sku}/>
      <Review flow={flow} {...props}/>
    </fieldset>
  </div>
}
