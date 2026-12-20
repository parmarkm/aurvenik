import { newId } from '../operation'
import { useState } from 'react'
import { blankIngredient, pinFormula, type Ingredient } from '../../shared/formula'
import { Choice, Mass, Numeric, Order, Percent, Text } from './Fields'
import type { FormProps } from './Overview'
import { amount } from './FormulaSummary'
import { Pick } from './Pick'

type Props = FormProps & { line: Ingredient; patch: (fields: Partial<Ingredient>) => void }

function Source({ client, line: l, patch, formula }: Props) {
  const kind = l.unit === 'mg' || l.mgPerUnit ? 'ingredient' : l.unit === 'count' ? 'packaging' : undefined
  const components = new Set(formula.ingredients.map(x => x.component).filter(Boolean))
  return <>
    <Choice label="Internal transfer" value={l.transferFrom} set={transferFrom => patch({ transferFrom, code: '' })}>
      <option value="">Raw input</option>
      {Array.from(components).map(name => <option key={name}>{name}</option>)}
    </Choice>
    {!l.transferFrom && kind && <Choice label="Material match" value={l.code} set={code => {
      const item = client.book.materials.find(m => m.code === code)
      patch({ code, material: l.material || item?.name || '' })
    }}>
      <option value="">Needs matching</option>
      {client.book.materials.filter(m => m.kind === kind).map(m =>
        <option key={m.code} value={m.code}>{m.code} · {m.name}</option>)}
    </Choice>}
    <Choice label="Consumed at" value={l.stepId} set={stepId => patch({ stepId })}>
      <option value="">Choose a step</option>
      {formula.steps.map((s, i) => <option key={s.id} value={s.id}>{i + 1} · {s.component} {s.action.slice(0, 40)}</option>)}
    </Choice>
  </>
}

function Purchasing({ line: l, patch }: Props) {
  const Quantity = l.unit === 'mg' || l.mgPerUnit ? Mass : Numeric
  return <div className="formula-fields">
    <Percent label="Recovery" value={l.recoveryBps} set={recoveryBps => patch({ recoveryBps })}/>
    <Percent label="Allowance" value={l.allowanceBps} set={allowanceBps => patch({ allowanceBps })}/>
    <Quantity label="Working extra" value={l.extra} set={extra => patch({ extra })}/>
    <Quantity label="Reserve per material" value={l.reserve} set={reserve => patch({ reserve })}/>
    <Quantity label="Pack size" value={l.pack} set={pack => patch({ pack })}/>
    <Text label="Grade or specification" value={l.grade} set={grade => patch({ grade })}/>
    <Text label="Condition" value={l.condition} set={condition => patch({ condition })}/>
    <Text label="Supplier or brand" value={l.supplier} set={supplier => patch({ supplier })}/>
    <Text label="Allergens" value={l.allergens} set={allergens => patch({ allergens })}/>
    <Text label="Possible substitute" value={l.substitute} set={substitute => patch({ substitute })}/>
    {l.unit !== 'mg' && <>
      <Numeric label={'mg per ' + l.unit} value={l.mgPerUnit} set={mgPerUnit => patch({ mgPerUnit, code: '' })}/>
      <Text label="Reviewed conversion basis" value={l.conversion} set={conversion => patch({ conversion })}/>
    </>}
  </div>
}

function Allocation(props: Props) {
  const { line: l, patch } = props
  const Quantity = l.unit === 'mg' ? Mass : Numeric
  return <>
    <div className="formula-fields">
      <Text label="Component" value={l.component} set={component => patch({ component })}/>
      <Text label="Ingredient" value={l.material} set={material => patch({ material, ref: '', code: '' })}/>
      <Choice label="Unit" value={l.unit} set={unit => patch({
        unit: unit as Ingredient['unit'], quantity: 0, code: '', pack: unit === 'mg' ? 1000 : 1, reserve: 0, extra: 0, mgPerUnit: 0, conversion: '',
      })}>
        <option value="mg">Mass (g, kg, mg)</option><option>ml</option><option value="count">Count or packaging</option><option>mm</option>
      </Choice>
      <Quantity label="Prepared amount" value={l.quantity} set={quantity => patch({ quantity })}/>
      <Text label="Component yield" value={l.componentYield} set={componentYield => patch({ componentYield })}/>
      <Text label="Destination" value={l.destination} set={destination => patch({ destination })}/>
      <Source {...props}/>
    </div>
    {!l.transferFrom && l.unit !== 'mg' && !l.mgPerUnit &&
      <p>Counts can match packaging. To match a weighed ingredient, review its mg conversion below.</p>}
    {!l.transferFrom && <details><summary className="workspace-disclosure">Recovery, packs and specification</summary>
      <Purchasing {...props}/>
    </details>}
    {l.source.map(p => <p key={p.sku}>Copied from {p.sku} · revision {p.revision}</p>)}
  </>
}

function Pin({ client, formula, update }: FormProps) {
  const [error, setError] = useState('')
  function add(id: string) {
    const draft = client.book.drafts.find(d => d.id === id)
    if (!draft) return
    try {
      update(pinFormula(formula, draft.formula, draft.revision, newId()))
      setError('')
    } catch { setError('Check variant details, purchasing settings and circular dependencies before adding a recipe.') }
  }
  return <>
    <Choice label="Include one batch from a saved revision" value="" set={add}>
      <option value="">Choose sub-recipe</option>
      {client.book.drafts.map(d => <option key={d.id} value={d.id}>{d.formula.name} · {d.formula.sku} r{d.revision}</option>)}
    </Choice>
    {error && <p role="alert" className="workspace-error">{error}</p>}
  </>
}

export function Ingredients(props: FormProps) {
  const { formula: { ingredients: rows }, update } = props
  const [added, show] = useState('')
  const set = (ingredients: Ingredient[]) => update({ ingredients })
  return <section className="workspace-stack">
    <h3>Component allocations</h3>
    <p>Enter prepared amounts. Add transfers inside a destination component without a second raw charge.</p>
    {rows.map((line, i) => <details className="formula-row" key={line.id} open={line.id === added}>
      <summary>{i + 1} · {line.component} {line.material || 'New ingredient'} · {amount(line.quantity, line.unit)}
        {line.transferFrom && ' from ' + line.transferFrom}</summary>
      <Order rows={rows} index={i} label={'ingredient ' + (i + 1)} set={set}/>
      <Allocation {...props} line={line} patch={fields => set(rows.with(i, { ...line, ...fields }))}/>
    </details>)}
    <div className="workspace-fields">
      <button className="secondary" onClick={() => {
        const id = newId()
        set([...rows, { ...blankIngredient(id), quantity: 0 }])
        show(id)
      }}>
        Add ingredient
      </button>
      {!!props.client.book.drafts.length && <Pin {...props}/>}
    </div>
  </section>
}

export function Estimate({ client, formula }: FormProps) {
  const [units, set] = useState(formula.yieldUnits)
  const stock = Object.fromEntries(client.book.materials.map(m => [m.code, m.available]))
  return <section className="workspace-stack">
    <Numeric label="Estimate yield (units)" value={units} set={set}/>
    <Pick formula={formula} units={units} stock={stock}/>
    {units !== formula.yieldUnits && <p>Review tray loads, geometry, timing and decoration counts before making this size.</p>}
  </section>
}
