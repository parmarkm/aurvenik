import { newId } from '../operation'
import { useState } from 'react'
import { blankStep, type Step } from '../../shared/formula'
import { Numeric, Order, Text } from './Fields'
import type { FormProps } from './Overview'
import { Photos } from './Photos'

type StepProps = { s: Step; patch: (change: Partial<Step>) => void }

function Instruction({ s, patch }: StepProps) {
  return <div className="formula-fields wide">
    <Text label="Step or component" value={s.component} set={component => patch({ component })}/>
    <Text label="Station" value={s.station} set={station => patch({ station })}/>
    <Text label="Tools" value={s.tools} set={tools => patch({ tools })}/>
    <Text label="Allocated inputs" value={s.inputs} set={inputs => patch({ inputs })}/>
    <Text label="Action" multiline value={s.action} set={action => patch({ action })}/>
    <Text label="Target and temperature" multiline value={s.target} set={target => patch({ target })}/>
    <Text label="Time window" value={s.time} set={time => patch({ time })}/>
    <Numeric label="Timer (seconds)" value={s.timerSeconds} set={timerSeconds => patch({ timerSeconds })}/>
    <Text label="Endpoint" value={s.endpoint} set={endpoint => patch({ endpoint })}/>
    <Text label="Tolerance" value={s.tolerance} set={tolerance => patch({ tolerance })}/>
    <Text label="Required check" multiline value={s.check} set={check => patch({ check })}/>
    <Text label="Corrective action" multiline value={s.correction} set={correction => patch({ correction })}/>
    <label><input type="checkbox" checked={s.critical} onChange={e => patch({ critical: e.target.checked })}/> Critical safety check</label>
    <label><input type="checkbox" checked={s.parallel} onChange={e => patch({ parallel: e.target.checked })}/> Parallel step</label>
  </div>
}

function Dependencies({ s, patch, steps }: StepProps & { steps: Step[] }) {
  return <details><summary className="workspace-disclosure">Dependencies · {s.after.length}</summary>
    {steps.filter(other => s !== other).map(step =>
      <label key={step.id} className="workspace-fields">
        <input type="checkbox" checked={s.after.includes(step.id)} onChange={e => patch({
          after: e.target.checked ? [...s.after, step.id] : s.after.filter(id => id !== step.id),
        })}/>
        After {steps.indexOf(step) + 1} · {step.component} {step.action.slice(0, 40)}
      </label>)}
  </details>
}

export function Method({ client, formula, update }: FormProps) {
  const steps = formula.steps
  const set = (steps: Step[]) => update({ steps })
  const [added, show] = useState('')
  function add() {
    const id = newId()
    set([...steps, blankStep(id)])
    show(id)
  }
  return <section className="workspace-stack">
    <h3>Method and checks</h3>
    {steps.map((s, i) => {
      const patch = (change: Partial<Step>) => set(steps.with(i, { ...s, ...change }))
      return <details key={s.id} className="formula-row" open={s.id === added}>
        <summary>{i + 1}. {s.component} {s.action.slice(0, 65)} {s.critical && '· Critical'}</summary>
        <Order rows={steps} set={set} index={i} label={'step ' + (i + 1)}/>
        <Instruction s={s} patch={patch}/>
        <Dependencies s={s} patch={patch} steps={steps}/>
        <Photos client={client} ids={s.photos} stepId={s.id} set={photos => patch({ photos })}/>
      </details>
    })}
    <button className="secondary" onClick={add}>Add step</button>
  </section>
}
