import { Boxes, CheckCircle2, CircleAlert, Coffee } from 'lucide-react'
import type { MaterialRecipe } from '../../shared/inventory'
import { compareMaterials } from '../batches/useMaterialCheck'
import { materialQuantity } from '../materials/stockAction'
import { useRecipeStock } from './RecipeStock'
import { portion, unitsLabel, yieldHint } from './portion'
import './recipeUse.css'

export function Preparation({ cafe }: { cafe: boolean }) {
  const Icon = cafe ? Coffee : Boxes
  return <span className="recipe-preparation"><Icon size={16}/>{cafe ? 'Café · Made to order' : 'Bakery batch'}</span>
}

function MaterialRows({ rows }: { rows: ReturnType<typeof compareMaterials> }) {
  return <dl>
    {rows.map(({ kind, key, name, quantity, gap, blocked }) => <div key={kind + ':' + key}>
      <dt>{name}</dt>
      <dd>
        {materialQuantity(quantity, kind)} needed
        {gap > 0 && <strong>{materialQuantity(gap, kind)} short</strong>}
        {blocked && <small>Expired or held stock excluded</small>}
      </dd>
    </div>)}
  </dl>
}

type Props = { recipe: MaterialRecipe; cafe: boolean }
function StockCheck({ recipe, cafe }: Props) {
  const { balances, checking } = useRecipeStock()
  const check = portion(recipe, cafe)
  if (!check) return null
  if (!balances) return <p>{checking ? 'Checking stock…' : 'Stock unavailable. Refresh recipes to check again.'}</p>
  const rows = compareMaterials(check.needs, balances)
  const short = rows.filter(row => row.gap > 0).length
  const Icon = short ? CircleAlert : CheckCircle2
  return <details className="recipe-check" data-short={short > 0}>
    <summary>
      Stock for {cafe ? '1 serving' : unitsLabel(check.quantity)}
      <strong><Icon size={15}/>{short ? short + (short === 1 ? ' material short' : ' materials short') : 'Available'}</strong>
    </summary>
    <MaterialRows rows={rows}/>
  </details>
}

export function RecipeUse({ recipe, cafe }: Props) {
  if (!recipe.yieldUnits) return <p className="recipe-yield-help">
    {cafe ? 'Set the recipe yield before selling this item.' : 'Set the recipe yield before planning a bakery batch.'}
  </p>
  return <section className="recipe-use">
    <p>{yieldHint(recipe.yieldUnits, cafe)}</p>
    <p>{cafe ? 'Stock is deducted at payment.' : 'Stock is deducted when production starts.'}</p>
    <StockCheck recipe={recipe} cafe={cafe}/>
  </section>
}
