import { useState } from 'react'
import type { Step } from '../../shared/formula'
import { tastingBlockers } from '../../shared/trials'
import { FormulaSummary } from '../formula'
import { Choice, Facts, Missing } from './fields'
import type { View } from './model'
import { Design } from './Design'
import { History } from './History'
import { Photos } from './Photos'
import { ObservationForm } from './ObservationForm'

function activeStep({ run, client }: View) {
  const steps = run.formula.steps
  const named = client.intent?.section
  const requested = named && steps.find(s => [s.component, s.action, s.check].join(' ').toLowerCase().includes(named))
  if (requested) return requested.id
  return run.observations.findLast(o => o.stepId && o.section === 'process')?.stepId ?? steps[0].id
}

function StepDetails({ client, run, step }: View & { step: Step }) {
  const rows = run.formula.ingredients.filter(line => line.stepId === step.id || (!line.stepId && line.component === step.component))
  return <div className="workspace-stack">
    <h3>{step.action}</h3>
    {step.critical && <strong className="trial-unsaved">Critical safety check · stop on failure</strong>}
    <Facts values={{ Station: step.station, Tools: step.tools, Inputs: step.inputs, Target: step.target, Time: step.time,
      Endpoint: step.endpoint, Tolerance: step.tolerance, Check: step.check, Correction: step.correction,
      After: step.after.map(id => run.formula.steps.find(s => s.id === id)?.action).join(', '),
      Parallel: step.parallel ? 'Yes' : undefined }}/>
    {rows.length > 0 && <ul>{rows.map(i => <li key={i.id}>
      {i.material} · {i.unit === 'mg' ? i.quantity / 1000 + ' g' : i.quantity + ' ' + i.unit}
    </li>)}</ul>}
    <Photos client={client} ids={step.photos}/>
  </div>
}

type Controls = { view: View; move: (id: string) => void; step: Step }

function StepNavigation({ view: { run }, move, step }: Controls) {
  const { steps } = run.formula
  const index = steps.indexOf(step)
  return <div className="workspace-stack">
    <Choice label="Method step" value={step.id} onChange={e => move(e.target.value)}>
      {steps.map((s, i) => {
        const saved = run.observations.findLast(o => o.stepId === s.id)
        return <option key={s.id} value={s.id}>{i + 1}. {s.component} · {s.action} {saved && '· ' + saved.result}</option>
      })}
    </Choice>
    <div className="trial-line">
      <button className="secondary" disabled={index === 0} onClick={() => move(steps[index - 1].id)}>Previous step</button>
      <span>{index + 1} / {steps.length}</span>
      <button className="secondary" disabled={index + 1 === steps.length} onClick={() => move(steps[index + 1].id)}>Next step</button>
    </div>
  </div>
}

export function Chef({ view, leave }: { view: View; leave: () => boolean }) {
  const { client, run } = view
  const [id, select] = useState(() => activeStep(view))
  const step = run.formula.steps.find(row => row.id === id) ?? run.formula.steps[0]
  const items = run.observations.filter(o => o.stepId === step.id)
  return <div className="workspace-stack">
    <details><summary>Frozen formula, equipment and programme</summary>
      <FormulaSummary formula={run.formula} renderPhoto={photo => <Photos client={client} ids={[photo]}/>}/>
    </details>
    <Design {...view}/>
    <Missing title="Before tasting" reasons={tastingBlockers(run)}/>
    <StepNavigation view={view} move={next => { if (leave()) select(next) }} step={step}/>
    <StepDetails {...view} step={step}/>
    <History run={run} client={client} items={items}/>
    <ObservationForm key={step.id} {...view} section="process" stepId={step.id}/>
  </div>
}
