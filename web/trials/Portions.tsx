import { useState, type FormEvent } from 'react'
import { comparePortions, tastingBlockers, type PortionSize } from '../../shared/trials'
import { money } from '../format'
import { entry, Facts, Field, Missing, stamp } from './fields'
import { canReview, type View } from './model'

export function portion(data: FormData, index: number): PortionSize {
  const n = (key: string) => Number(entry(data, key + index))
  return {
    grams: n('grams'), served: n('served'), leftoverG: n('leftoverG'), reorders: n('reorders'),
    pricePaise: n('pricePaise'), costPaise: n('costPaise'), minutes: n('minutes'), daypart: entry(data, 'daypart' + index),
  }
}

function Portion({ index, size }: { index: number; size?: PortionSize }) {
  return <div className="trial-soft workspace-stack">
    <h3>Size {index + 1}</h3>
    <div className="trial-fields">
      <Field label="Grams" name={'grams' + index} type="number" min="1" defaultValue={size?.grams} required/>
      <Field label="Served" name={'served' + index} type="number" min="0" max="20" defaultValue={size?.served} required/>
      <Field label="Leftover (g)" name={'leftoverG' + index} type="number" step="any" min="0" defaultValue={size?.leftoverG} required/>
      <Field label="Would reorder" name={'reorders' + index} type="number" min="0" max="20" defaultValue={size?.reorders} required/>
      <Field label="Price per unit (paise)" name={'pricePaise' + index} type="number" min="1" defaultValue={size?.pricePaise} required/>
      <Field label="Total cost (paise)" name={'costPaise' + index} type="number" min="0" defaultValue={size?.costPaise} required/>
      <Field label="Minutes" name={'minutes' + index} type="number" min="1" defaultValue={size?.minutes} required/>
      <Field label="Daypart" name={'daypart' + index} defaultValue={size?.daypart} required/>
    </div>
  </div>
}

export function PortionResults({ sizes, product }: { sizes: PortionSize[]; product: string }) {
  const { blockers, results } = comparePortions(product, sizes)
  if (blockers.length) return <Missing title="Incomplete comparison" reasons={blockers}/>
  return results.map((row, index) => <Facts key={index} values={{
    'Size (g)': sizes[index].grams, Leftover: row.leftoverPct.toFixed(2) + '%',
    'Reorder intent': row.reorderPct.toFixed(2) + '%', 'Contribution per hour': money(row.hourPaise),
  }}/>)
}

function Editor({ client, run }: View) {
  const [sizes, set] = useState(run.sizes ?? [])
  const { blockers } = comparePortions(run.formula.productId, sizes)
  const editable = !run.decision && canReview(client)
  function compute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    set([portion(data, 0), portion(data, 1)])
  }
  return <form className="workspace-stack" onInput={() => set([])} onSubmit={compute}>
    <fieldset disabled={!editable} className="trial-pair">
      <Portion index={0} size={run.sizes?.[0]}/><Portion index={1} size={run.sizes?.[1]}/>
    </fieldset>
    {editable && <button className="secondary">Compare sizes</button>}
    {sizes.length > 0 && <PortionResults sizes={sizes} product={run.formula.productId}/>}
    {editable && !blockers.length && <button className="primary" disabled={client.busy} type="button"
      onClick={() => client.confirm({ action: 'comparePortions', runId: run.id, revision: run.revision, sizes },
        run.sku + ' · ' + run.version + ' · ' + sizes.map(s => s.grams + ' g × ' + s.served).join(' vs '))}>
      Review comparison
    </button>}
  </form>
}

export function Portions(view: View) {
  const { run } = view
  const { applicable, blockers } = comparePortions(run.formula.productId, [])
  if (!applicable) return <p className="workspace-status">{blockers.join(' ')}</p>
  if (run.stage !== 'T04') return <p>Choose a T04 trial for this comparison.</p>
  const required = tastingBlockers(run)
  return <div className="workspace-stack">
    <p>Alternate portions at matching price and daypart. Serve 20 of each size.</p>
    {run.portionReview && <p>Saved by {run.portionReview.operator} · {stamp(run.portionReview.at)}</p>}
    {required.length ? <Missing title="Tasting blocked" reasons={required}/> : <Editor {...view}/>}
  </div>
}
