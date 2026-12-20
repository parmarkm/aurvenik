import type { Formula } from '../../shared/formula'
import type { StudioClient } from '../studioClient'
import { Mass, Numeric, Text } from './Fields'
import { Photos } from './Photos'

export type FormProps = { client: StudioClient; formula: Formula; update: (patch: Partial<Formula>) => void }

export function Overview({ client, formula: f, update, pinned }: FormProps & { pinned: boolean }) {
  return <section className="workspace-stack">
    <h3>Variant details</h3>
    <div className="formula-fields">
      <Text label="Working name" value={f.name} set={name => update({ name })}/>
      <Text label="Internal SKU" disabled={pinned} value={f.sku} set={sku => update({ sku: sku.toUpperCase() })}/>
      <Text label="Original recipe ID" value={f.productId} set={productId => update({ productId })}/>
      <Text label="Range" value={f.range} set={range => update({ range })}/>
      <Text label="Dietary status" value={f.diet} set={diet => update({ diet })}/>
      <Numeric label="Base yield (units)" value={f.yieldUnits} set={yieldUnits => update({ yieldUnits })}/>
      <Mass label="Unit weight" value={f.unitMg} set={unitMg => update({ unitMg })}/>
      <Numeric label="Servings" value={f.servings} set={servings => update({ servings })}/>
      <Text label="Portion size" value={f.portion} set={portion => update({ portion })}/>
      <Text label="Approved loads · full load last" value={f.loads.join(',')}
        set={value => update({ loads: value.split(',') })}/>
    </div>
    <Description formula={f} update={update}/>
    <Photos client={client} ids={f.photos} set={photos => update({ photos })}/>
  </section>
}

const notes = {
  description: 'Description and scope', taste: 'Intended taste', allergens: 'Allergens and separation',
  limits: 'Safety limits and stops', geometry: 'Geometry and tolerances', design: 'Design and placement',
  finish: 'Assembly, finish and cuts', acceptance: 'Acceptance checks', packing: 'Packing and clearance',
  holding: 'Holding', dispatch: 'Dispatch', nutrition: 'Nutrition estimate and basis', workingStock: 'Working stock notes',
}

function Description({ formula, update }: Omit<FormProps, 'client'>) {
  return <div className="formula-fields wide">
    {(Object.keys(notes) as (keyof typeof notes)[]).map(key =>
      <Text key={key} label={notes[key]} multiline value={formula[key]} set={value => update({ [key]: value })}/>)}
  </div>
}
