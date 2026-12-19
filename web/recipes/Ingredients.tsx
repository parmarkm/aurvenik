import { Plus, Trash2 } from 'lucide-react'
import { MaterialPicker } from '../materials/MaterialPicker'
import { useRecipeStock } from './RecipeStock'
import { PackagingFields } from './Packaging'
import { unitsLabel } from './portion'
import type { Fields } from './draft'

type Inputs = Extract<Fields['draft'], { action: 'create' }>['lines']

function CreateLines({ lines, set }: { lines: Inputs; set: (lines: Inputs) => void }) {
  const { items } = useRecipeStock()
  function change(index: number, patch: Partial<Inputs[number]>) {
    set(lines.map((line, i) => i === index ? { ...line, ...patch } : line))
  }
  return <>
    <div className="recipe-inputs"><span>Ingredient</span><span>Grams</span></div>
    {lines.map((line, i) => <div key={i} className="recipe-inputs">
      <MaterialPicker items={items} kind="ingredient" label={'Ingredient ' + (i + 1)} value={line.name}
        change={name => change(i, { name })}/>
      <input aria-label={'Grams ' + (i + 1)} value={line.grams} inputMode="numeric" placeholder="g"
        onChange={event => change(i, { grams: event.target.value })}/>
      <button type="button" disabled={lines.length === 1} aria-label={'Remove ingredient ' + (i + 1)}
        onClick={() => set(lines.filter((_, index) => index !== i))}><Trash2 size={17}/></button>
    </div>)}
    <button type="button" className="secondary" disabled={lines.length >= 40}
      onClick={() => set([...lines, { name: '', grams: '' }])}><Plus size={16}/>Add ingredient</button>
  </>
}

type YieldDraft = Extract<Fields['draft'], { action: 'create' | 'yield' }>

function YieldInput({ draft, update, cafe }: { draft: YieldDraft; update: Fields['update']; cafe: boolean }) {
  const units = Number(draft.units)
  const valid = Number.isInteger(units) && units >= 1 && units <= 999
  const amount = valid ? unitsLabel(units) : 'the whole recipe'
  return <div className="recipe-basis">
    <label>Finished units per recipe
      <input autoFocus inputMode="numeric" value={draft.units} placeholder="1–999"
        onChange={event => update({ ...draft, units: event.target.value })}/>
    </label>
    <p>{draft.action === 'create' ? 'Enter total ingredient weights for ' + amount + '.' : 'Ingredient weights stay unchanged.'}
      {' '}{cafe ? 'Each sale uses the portion sold.' : 'This is the minimum batch size.'}</p>
  </div>
}

export function Ingredients({ draft, update, cafe }: Fields & { cafe: boolean }) {
  if (draft.action === 'packaging') return <PackagingFields lines={draft.lines} set={lines => update({ ...draft, lines })}/>
  if (draft.action === 'yield' || draft.action === 'create') {
    return <>
      <YieldInput draft={draft} update={update} cafe={cafe}/>
      {draft.action === 'create' && <CreateLines lines={draft.lines} set={lines => update({ ...draft, lines })}/>}
    </>
  }
  return <>
    <div className="recipe-before"><b>{draft.line.name}</b><span>Currently {draft.line.grams} g</span></div>
    <label>New weight (g)
      <input autoFocus value={draft.grams} inputMode="numeric" placeholder="Whole grams"
        onChange={event => update({ ...draft, grams: event.target.value })}/>
    </label>
  </>
}
