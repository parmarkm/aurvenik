import type { BatchPlan } from '../../shared/batches'
import { ingredientRequirements } from '../../shared/materials'
import { materialQuantity, useMaterialTotals } from './Materials'

export function IngredientCheck({ plan, yieldUnits }: { plan: BatchPlan; yieldUnits: number }) {
  const { rows, failed } = useMaterialTotals()
  return <details className="workspace-card ingredient-check">
    <summary className="workspace-disclosure">Compare ingredient receipts</summary>
    <p>Recorded receipts are cumulative. Check physical stock before starting production.</p>
    {failed ? <p role="status">Could not load material receipts.</p> : !rows ? <p role="status">Loading material receipts…</p> :
      <ul>{ingredientRequirements(plan.ingredients, yieldUnits, plan.quantity, rows).map(line => <li key={line.name}>
        <strong>{line.name}</strong> · {materialQuantity(line.required, 'ingredient')} required ·{' '}
        {line.recorded === undefined ? 'No receipts recorded' : materialQuantity(line.recorded, 'ingredient') + ' received'}
        {!!line.gap && <> · {materialQuantity(line.gap, 'ingredient')} below requirement</>}
      </li>)}</ul>}
  </details>
}
