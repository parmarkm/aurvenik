import { useState } from 'react'
import { sections, type Section } from '../../shared/trials'
import type { ReferenceWorksheet } from '../../shared/reference'
import { History, Outcome } from './History'
import { canReview, type View } from './model'
import { Choice } from './fields'
import { ObservationForm } from './ObservationForm'
import { Sheet, Worksheets } from './WorksheetViews'
import { latestSheets, useWorksheets } from './worksheets'
import { PanelResults } from './Panel'
import { PortionResults } from './Portions'
import { Print } from './Print'

const keys = Object.keys(sections) as Section[]

function ComparisonPages({ run, client }: View) {
  const { panel, sizes } = run
  const a = client.book.trials.runs.find(row => row.id === panel?.controlId)
  if (a && panel) return <section>
    <h3>Guest panel · {a.version} / {run.version} · {panel.selection ?? 'Pending'}</h3>
    <PanelResults a={a} b={run} pairs={panel.pairs}/>
    <table className="workspace-table">
      <thead><tr>{['Guest', 'First', 'Vote', 'Eligible', 'Liking', 'Familiarity', 'Seasoning', 'Age', 'Drink', '°C', 'Comment']
        .map(text => <th key={text}>{text}</th>)}</tr></thead>
      <tbody>{panel.pairs.map((p, i) => <tr key={i}>
        <td>{p.guest}</td><td>{p.first}</td><td>{p.vote}</td><td>{p.eligible ? 'Yes' : 'No'}</td>
        <td>{p.liking}</td><td>{p.familiarity}</td><td>{p.seasoning}</td>
        <td>{p.age}</td><td>{p.drink}</td><td>{p.temperature}</td><td>{p.comment}</td>
      </tr>)}</tbody>
    </table>
  </section>
  return sizes ? <section><h3>Portions</h3><PortionResults product={run.formula.productId} sizes={sizes}/></section> : null
}

function RecordPages({ pages, run, client }: View & { pages: ReferenceWorksheet[] }) {
  return <>
    <section>
      {keys.map((section, i) => <article key={section}>
        <h3>{i + 1}. {sections[section]}</h3>
        <History run={run} client={client} items={run.observations.filter(item => item.section === section && !item.worksheet)}/>
      </article>)}
      <Outcome run={run}/>
    </section>
    <ComparisonPages client={client} run={run}/>
    {pages.map(page => {
      const sheets = latestSheets(run.observations, page.page)
      if (!sheets.size) return <section key={page.page}><Sheet page={page}/></section>
      return [...sheets.values()].map(saved => <section key={saved.id}><Sheet page={page} saved={saved}/></section>)
    })}
  </>
}

type Props = View & { leave: () => boolean }

function SectionEntry({ view, section }: { view: View; section: Section }) {
  const { client, run } = view
  const items = run.observations.filter(item => item.section === section)
  return <div className="workspace-stack">
    <h3>{sections[section]}</h3>
    <History run={run} items={items} client={client}/>
    {section === 'lots' && !run.decision && canReview(client) && <details open={client.intent?.clearance}>
      <summary>Sign safety clearance</summary><ObservationForm {...view} section="lots" safety/>
    </details>}
    {section === 'transport' && <p>Transport evidence alone cannot establish shelf life.</p>}
    <ObservationForm {...view} section={section}/>
  </div>
}

export function Record({ leave, ...view }: Props) {
  const { client, run } = view
  const section = client.intent?.section
  const [selected, select] = useState<Section | 'forms'>(section === 'costs' || section === 'forms' ? section : 'lots')
  const { pages, failed, retry } = useWorksheets(view)
  const title = [run.sku, 'Revision ' + run.draftRevision, run.version, run.batchId, 'Trial record only'].join(' · ')
  return <div className="workspace-stack">
    <div className="trial-line">
      <Choice label="Record section" value={selected} onChange={e => { if (leave()) select(e.target.value as typeof selected) }}>
        {keys.map((key, i) => <option key={key} value={key}>{i + 1}. {sections[key]}</option>)}
        {run.referenceId && <option value="forms">Original worksheets</option>}
      </Choice>
      {(pages || !run.referenceId) && <Print title={title} landscape><RecordPages {...view} pages={pages ?? []}/></Print>}
    </div>
    {failed && <p role="alert">Could not load the guide. <button className="secondary" onClick={retry}>Retry</button></p>}
    {selected !== 'forms' ? <SectionEntry view={view} section={selected} key={selected}/> :
      !run.referenceId ? <p>This batch has no reference worksheets. Choose a record section to enter observations.</p> :
        pages ? <Worksheets {...view} leave={leave} pages={pages}/> : !failed && <p>Loading worksheets…</p>}
  </div>
}
