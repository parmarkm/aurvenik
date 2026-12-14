import { Plus, Trash2 } from 'lucide-react'
import type { PackagingLine } from '../../shared/recipes'
import type { Fields } from './draft'

type Lines = Extract<Fields['draft'], { action: 'packaging' }>['lines']

function List({ lines }: { lines: PackagingLine[] }) {
  return <ul className="recipe-preview">
    {lines.map(({ name, units }) => <li key={name}><b>{name}</b><span>× {units}</span></li>)}
  </ul>
}

export function PackagingSummary({ lines, edit }: { lines?: PackagingLine[]; edit: () => void }) {
  return <section className="recipe-packaging" aria-label="Packaging per finished unit">
    <div className="recipe-sum">
      <span>Packaging per finished unit</span>
      <button className="secondary" onClick={edit}>Edit packaging</button>
    </div>
    {lines?.length ? <List lines={lines}/> : <p>No packaging set.</p>}
  </section>
}

export function PackagingFields({ lines, set }: { lines: Lines; set: (lines: Lines) => void }) {
  function change(index: number, patch: Partial<Lines[number]>) {
    set(lines.map((line, i) => i === index ? { ...line, ...patch } : line))
  }
  return <>
    <p>Use the delivery names in Materials. Enter quantities for one finished item.</p>
    {lines.length > 0 && <div className="recipe-inputs"><span>Material</span><span>Units</span></div>}
    {lines.map((line, i) => <div className="recipe-inputs" key={i}>
      <input aria-label={'Packaging name ' + (i + 1)} value={line.name} maxLength={64} placeholder="Bread bag"
        onChange={event => change(i, { name: event.target.value })}/>
      <input aria-label={'Packaging units ' + (i + 1)} inputMode="numeric" value={line.units}
        onChange={event => change(i, { units: event.target.value })}/>
      <button type="button" aria-label={'Remove packaging ' + (i + 1)}
        onClick={() => set(lines.filter((_, index) => index !== i))}><Trash2 size={17}/></button>
    </div>)}
    {!lines.length && <p className="recipe-notice">Saving removes all packaging from this recipe.</p>}
    <button type="button" className="secondary" disabled={lines.length >= 40}
      onClick={() => set([...lines, { name: '', units: '1' }])}><Plus size={16}/>Add packaging material</button>
  </>
}

export function PackagingPreview({ before, after }: { before?: PackagingLine[]; after: PackagingLine[] }) {
  return <>
    {before?.length ? <><p>Current packaging per item</p><List lines={before}/></> : null}
    {after.length ? <><p>New packaging per item</p><List lines={after}/></>
      : <p className="recipe-notice">Remove all packaging from this recipe.</p>}
    <p>Changes apply to new batch plans.</p>
  </>
}
