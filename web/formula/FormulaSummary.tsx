import type { ReactNode } from 'react'
import { formulaDiff, scaleIngredient, type Formula, type Ingredient, type Programme, type Step } from '../../shared/formula'
import { formatQuantity } from '../../shared/supply'
import { Pick } from './Pick'
import './formula.css'

type Photos = { renderPhoto?: (id: string) => ReactNode }
type Props = Photos & { formula: Formula; yieldUnits?: number }

export function amount(value: number, unit: Ingredient['unit'] = 'mg') {
  return unit === 'mg' ? formatQuantity(value, 'ingredient') : value + ' ' + unit
}

function Lines({ values }: { values: Record<string, string | undefined> }) {
  return <dl>{Object.entries(values).map(([key, value]) => value &&
    <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
}

function Materials({ formula: f, yieldUnits = f.yieldUnits }: Props) {
  return <section>
    <h3>Component allocations</h3>
    {f.ingredients.map(line => <article key={line.id}>
      <b>{line.component} · {line.material} · {amount(scaleIngredient(line, f.yieldUnits, yieldUnits), line.unit)}</b>
      {line.code && <span> · {line.code}</span>}
      <Lines values={{
        From: line.transferFrom, Destination: line.destination, Yield: line.componentYield, Grade: line.grade,
        Condition: line.condition, Supplier: line.supplier, Allergens: line.allergens, Alternative: line.substitute,
        Conversion: line.mgPerUnit ? line.mgPerUnit + ' mg / ' + line.unit + ' · ' + line.conversion : '',
        Source: line.source.map(p => p.sku + ' r' + p.revision).join(' → '),
        Step: line.stepId && String(f.steps.findIndex(s => s.id === line.stepId) + 1),
      }}/>
    </article>)}
    <Pick formula={f} units={yieldUnits}/>
  </section>
}

function Targets({ p }: { p: Programme }) {
  return <section>
    <h3>Equipment targets</h3>
    <Lines values={{
      Station: p.station, Calibration: p.calibration, Oven: p.oven, Setup: p.setup, 'Preheat (°C)': p.preheat,
      Tray: p.tray, 'Rails from bottom': p.rails, Load: p.load, Proofer: p.proofer, Proof: p.proof,
      'Proof temperature': p.proofTemperature, Humidity: p.humidity, Duration: p.proofTime, Rise: p.rise,
      Equipment: p.equipment, Texture: p.texture,
    }}/>
    {p.stages.map((s, i) => <article key={s.id}>
      <b>Stage {i + 1} · {s.component} · {s.temperature}°C · {s.min && s.max ? s.min + '–' + s.max + ' min' : 'Duration missing'}</b>
      <Lines values={{ 'Cycle preheat (°C)': s.preheat, Fan: s.fan, Steam: s.steam,
        'First check (min)': s.firstCheck, 'Recheck (min)': s.recheck, Endpoint: s.endpoint }}/>
    </article>)}
  </section>
}

function Method({ steps, renderPhoto }: { steps: Step[] } & Photos) {
  return <section><h3>Method</h3>
    {steps.map((s, i) => <article key={s.id}>
      <b>{i + 1}. {s.component} {s.parallel && '· Parallel'} {s.critical && '· Critical check'}</b>
      <p>{s.action}</p>
      <Lines values={{
        After: s.after.map(id => steps.findIndex(step => step.id === id) + 1).join(', '),
        Station: s.station, Tools: s.tools, Inputs: s.inputs, Time: s.time, Target: s.target,
        Timer: s.timerSeconds ? s.timerSeconds + ' s' : '', Endpoint: s.endpoint, Tolerance: s.tolerance,
        Check: s.check, Correction: s.correction,
      }}/>
      {renderPhoto && s.photos.map(id => <div key={id}>{renderPhoto(id)}</div>)}
    </article>)}
  </section>
}

export function FormulaSummary({ formula: f, yieldUnits = f.yieldUnits, renderPhoto }: Props) {
  return <div className="formula-summary">
    <h3>{f.name} · {f.productId} {f.sku}</h3>
    <strong>{f.diet} · Yield {yieldUnits} × {amount(f.unitMg)} · {f.servings} servings · {f.portion}</strong>
    {renderPhoto && f.photos.map(id => <div key={id}>{renderPhoto(id)}</div>)}
    <Lines values={{ Range: f.range, Scope: f.description, Taste: f.taste, Allergens: f.allergens || 'Review required',
      'Safety stops': f.limits, Geometry: f.geometry, Loads: f.loads.join(' · '), 'Working stock': f.workingStock }}/>
    <Materials formula={f} yieldUnits={yieldUnits}/>
    <Targets p={f.programme}/>
    <Method steps={f.steps} renderPhoto={renderPhoto}/>
    <Lines values={{ Design: f.design, Finish: f.finish, Acceptance: f.acceptance, Packing: f.packing,
      Holding: f.holding, Dispatch: f.dispatch }}/>
  </div>
}

export function FormulaDiff({ before, after }: { before: Formula; after: Formula }) {
  const changes = formulaDiff(before, after)
  if (!changes.length) return <p>Same formula and targets.</p>
  return <div className="workspace-table-scroll"><table className="workspace-table formula-diff">
    <thead><tr><th>Change</th><th>Before</th><th>After</th></tr></thead>
    <tbody>{changes.map((line, i) => <tr key={i}>
      <th>{line.label}</th><td>{line.before}</td><td>{line.after}</td>
    </tr>)}</tbody>
  </table></div>
}
