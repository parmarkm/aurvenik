import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { MaterialTrace, TraceRecipe } from '../../../shared/materialTrace'
import { getMaterialTrace } from '../../api'
import { businessDate, time } from '../../format'
import { materialQuantity } from '../stockAction'
import { TraceBatches } from './TraceBatches'
import './trace.css'

type Props = { item: MaterialItem }

function recipeNeed(recipe: TraceRecipe, kind: MaterialItem['kind']) {
  const quantity = materialQuantity(recipe.quantity, kind)
  if (kind === 'packaging') return (recipe.quantity === 1 ? '1 unit' : quantity) + ' per finished item'
  if (!recipe.yieldUnits) return quantity + ' per recipe'
  const units = recipe.yieldUnits === 1 ? 'unit' : 'units'
  return quantity + ' for ' + recipe.yieldUnits + ' ' + units
}

function LinkedRecipes({ item, recipes }: Props & { recipes: TraceRecipe[] }) {
  return <section className="material-links">
    <h3>Linked recipes</h3>
    {!recipes.length && <p>No current recipe uses {item.name}.</p>}
    {recipes.map(recipe => <div key={recipe.productId}>
      <div className="material-line">
        <span><strong>{recipe.name}</strong> · v{recipe.revision}{!recipe.active && ' · Archived'}</span>
        <span>{recipeNeed(recipe, item.kind)}</span>
      </div>
      {item.kind === 'ingredient' && !recipe.yieldUnits &&
        <p>Set the yield in Recipes to deduct this ingredient for future production or sales.</p>}
    </div>)}
  </section>
}

function Trace({ item, data }: Props & { data: MaterialTrace }) {
  return <>
    <LinkedRecipes item={item} recipes={data.recipes}/>
    {!!data.sales?.length && <section className="material-links">
      <h3>Made-to-order sales</h3>
      {data.sales.map(sale => <div className="material-line" key={sale.productId + ':' + sale.recipeRevision}>
        <span><strong>{sale.name}</strong> · v{sale.recipeRevision} · {sale.sold} sold</span>
        <span>{materialQuantity(sale.used, item.kind)} used</span>
      </div>)}
    </section>}
    <section className="material-route">
      <h3>Production to sale</h3>
      {data.batches.length ? <>
        <p>Usage follows each saved recipe version. Finished stock and sales are counted in units per batch.</p>
        <TraceBatches kind={item.kind} batches={data.batches}/>
      </> : <p>No batch includes {item.name} yet.</p>}
    </section>
  </>
}

function useTrace(item: MaterialItem) {
  const [attempt, request] = useState(0)
  const [data, loaded] = useState<MaterialTrace>()
  const [error, failed] = useState(false)
  useEffect(() => {
    let live = true
    failed(false)
    loaded(undefined)
    const code = item.code
    getMaterialTrace(code).then(result => {
      if (result.code !== code) throw new Error()
      if (live) loaded(result)
    }).catch(() => { if (live) failed(true) })
    return () => { live = false }
  }, [attempt, item])
  return { data, error, refresh: () => request(value => value + 1) }
}

function Panel({ item }: Props) {
  const { data, error, refresh } = useTrace(item)
  if (error) return <div className="material-line workspace-error" role="alert">
    Could not load recipes and batches. <button type="button" className="secondary" onClick={refresh}>Retry trace</button>
  </div>
  if (!data) return <p role="status">Loading recipes and batches…</p>
  return <section aria-label="Material trace" className="material-trace">
    <Trace data={data} item={item}/>
    <div className="material-line">
      <p>As of {businessDate(data.asOf)} · {time(data.asOf)} IST</p>
      <button type="button" className="secondary" onClick={refresh}><RefreshCw size={15}/>Refresh trace</button>
    </div>
  </section>
}

export function MaterialTracePanel({ item }: Props) {
  return <Panel item={item} key={item.code}/>
}
