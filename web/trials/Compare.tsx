import { useState } from 'react'
import { chefScore, programmeTargets, type Observation, type TrialRun } from '../../shared/trials'
import type { StudioClient } from '../studioClient'
import { FormulaDiff } from '../formula'
import { Choice, Facts, stamp } from './fields'
import { CostResult } from './Costs'
import { History } from './History'
import { Photos } from './Photos'
import { runLabel, type View } from './model'

type Row = { label: string; target: string; matches: (reading: Observation) => boolean }

function ingredientRows({ formula }: TrialRun): Row[] {
  return formula.ingredients.map(line => ({
    label: line.component + ' · ' + line.material,
    target: line.unit === 'mg' ? line.quantity / 1000 + ' g' : line.quantity + ' ' + line.unit,
    matches: o => o.section === 'weighing' && o.ingredientId === line.id,
  }))
}

function methodRows({ formula }: TrialRun): Row[] {
  const steps: Row[] = formula.steps.map(step => ({
    label: step.action, target: [step.time, step.target, step.endpoint, step.check].filter(Boolean).join(' · '),
    matches: o => o.stepId === step.id && o.section === 'process',
  }))
  const stages: Row[] = programmeTargets(formula).map(s => ({
    label: 'Programme', target: s.label, matches: o => o.programmeId === s.id,
  }))
  return [...steps, ...stages]
}

function Actual({ item }: { item: Observation }) {
  const facts = Object.entries(item.measured ?? {}).filter(([key]) => key !== 'Programme')
  return <div>
    <strong>{item.result}</strong> · {item.actual} {item.unit}
    {item.elapsedSeconds != null && ' · ' + item.elapsedSeconds + ' s'}
    {facts.map(([name, value]) => <div key={name}>{name} · {value}</div>)}
    {item.correction && <p>{item.correction}</p>}
    <small>{item.operator} · {stamp(item.at)}</small>
  </div>
}

export function Actuals({ runs }: { runs: TrialRun[] }) {
  const rows = [...ingredientRows(runs[0]), ...methodRows(runs[0])]
  return <div className="workspace-table-scroll"><table className="workspace-table">
    <thead><tr><th>Check</th><th>Selected target</th>
      {runs.map(run => <th key={run.id}>{run.version} · {run.load}</th>)}
    </tr></thead>
    <tbody>{rows.map(({ label, target, matches }, i) => <tr key={i}>
      <th scope="row">{label}</th><td>{target}</td>
      {runs.map(run => {
        const items = run.observations.filter(matches)
        return <td key={run.id}>{items.length ? items.map(o => <Actual key={o.id} item={o}/>) : '—'}</td>
      })}
    </tr>)}</tbody>
  </table></div>
}

function Summary({ run, client }: View) {
  const photos = client.book.evidence.filter(e => e.runId === run.id)
  const ratings = run.observations.findLast(item => item.ratings)?.ratings
  const costs = run.observations.findLast(item => item.costs)?.costs
  const failed = run.observations.filter(o => ['Fail', 'Critical failure', 'Clarification'].includes(o.result))
  const score = ratings && chefScore(ratings).total
  return <div className="workspace-stack">
    <h3>{runLabel(run)}</h3>
    <Facts values={{ Load: run.load, Purpose: run.change, 'Chef score': score == null ? 'Incomplete' : score + '/100',
      Output: run.observations.findLast(o => o.section === 'measurements')?.actual, Failures: failed.length }}/>
    {failed.length > 0 && <History run={run} client={client} items={failed}/>}
    {costs && <CostResult value={costs}/>}
    <Photos client={client} ids={photos.map(item => item.id)}/>
  </div>
}

function ProductionDiff({ run, client }: { run: TrialRun; client: StudioClient }) {
  const live = client.book.trials.releases.findLast(r => r.sku === run.sku && !r.withdrawal && !r.supersededBy)
  if (!live) return <p>No current kitchen release for this SKU.</p>
  return <details><summary>Compared with {live.version} · current kitchen recipe</summary>
    <FormulaDiff before={live.formula} after={run.formula}/>
  </details>
}

export function Compare({ run, client }: View) {
  const others = client.book.trials.runs.filter(r => r.sku === run.sku && r.id !== run.id)
  const [id, select] = useState(run.parentId ?? others.at(-1)?.id)
  const before = others.find(r => r.id === id)
  return <div className="workspace-stack">
    <ProductionDiff run={run} client={client}/>
    {!others.length ? <p>Start another batch of this SKU to compare trial versions.</p> :
      <Choice label="Compare this trial against" value={id} onChange={e => select(e.target.value)}>
        {others.map(r => <option key={r.id} value={r.id}>{runLabel(r)}{r.id === run.parentId && ' · Parent'}</option>)}
      </Choice>}
    {before && <>
      <h3>{before.version} → {run.version}</h3>
      <FormulaDiff before={before.formula} after={run.formula}/>
      <Actuals runs={[run, before]}/>
      <div className="trial-pair">
        <Summary client={client} run={before}/>
        <Summary client={client} run={run}/>
      </div>
    </>}
  </div>
}
