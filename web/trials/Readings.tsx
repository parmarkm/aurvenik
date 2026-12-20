import type { Formula } from '../../shared/formula'
import { programmeTargets, type Section } from '../../shared/trials'
import { Choice, Field } from './fields'

const readings: Partial<Record<Section, string[]>> = {
  lots: ['Supplier', 'Lot', 'Expiry', 'Pack condition', 'Allergens', 'Cross-contact', 'Invoice reference'],
  weighing: ['Lot', 'Issued', 'Prepared', 'Used', 'Safe return', 'Discarded', 'Variance', 'Reason'],
  process: ['Machine', 'Calibration', 'Attachment', 'Speed', 'Mass', 'Probe °C', 'Actual time', 'Texture'],
  assembly: ['Raw weight', 'Loaded', 'Cooled', 'Trimmed', 'Transferred', 'Retained filling', 'Finish', 'Surplus', 'Loss'],
  measurements: ['Pieces', 'Good', 'Rejected', 'Net weight', 'Size', 'Thickness', 'Layers', 'Cut', 'Texture'],
  panel: ['Anonymous guest code', 'First flavour', 'Quality', 'Reorder intent'],
  assessment: ['Comparison product', 'Drink pairing', 'Reason'],
  transport: ['Packaging', 'Route', 'Handover', 'Arrival', 'Food °C', 'Box °C', 'Lid clearance', 'Movement',
    'Leakage', 'Cut', 'Hold', 'Service condition', 'Disposal'],
  decision: ['What worked', 'Fault', 'Likely cause', 'Action taken', 'Isolation', 'Affected lots', 'Disposal'],
}

type Inputs = { formula: Formula; section: Section }

function Targets({ formula, section }: Inputs) {
  if (section === 'weighing') return <Choice name="ingredientId" label="Ingredient target" required defaultValue="">
    <option value="">Choose component and ingredient</option>
    {formula.ingredients.map(i => <option key={i.id} value={i.id}>
      {i.component} · {i.material} · {i.unit === 'mg' ? i.quantity / 1000 + ' g' : i.quantity + ' ' + i.unit}
    </option>)}
  </Choice>
  if (section !== 'process') return null
  const programmes = programmeTargets(formula)
  if (!programmes.length) return null
  return <Choice name="programmeId" label="Programme target">
    <option value="">No machine stage</option>
    {programmes.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
  </Choice>
}

function equipment({ formula: { programme: p }, section }: Inputs) {
  if (section !== 'process') return []
  return [
    ...(p.oven !== 'Off' ? ['Panel °C', 'Fan', 'Steam input', 'Rail positions', 'Tray load', 'Doneness'] : []),
    ...(p.proofer !== 'Off' ? ['Tray °C', 'Tray RH %', 'Moisture events', 'Rise'] : []),
  ]
}

export function Readings(props: Inputs) {
  const { section } = props
  const labels = [...readings[section] ?? [], ...equipment(props)]
  if (!labels.length) return null
  return <>
    <Targets {...props}/>
    <details>
      <summary>{section === 'process' ? 'Machine and stage readings' : 'Measured details'}</summary>
      <div className="trial-fields">
        {labels.map(name => <Field key={name} label={name} name={'read:' + name}/>)}
      </div>
    </details>
  </>
}
