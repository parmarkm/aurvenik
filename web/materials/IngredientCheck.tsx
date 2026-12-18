import type { BatchPlan } from '../../shared/batches'
import { ingredientRequirements } from '../../shared/materials'
import { useCallback, useEffect, useState } from 'react'
import type { MaterialTotal } from '../../shared/materials'
import { getMaterials } from '../api'
import { materialQuantity } from './stockAction'
import './materials.css'

export function useMaterialTotals() {
  const [rows, setRows] = useState<MaterialTotal[]>()
  const [failed, fail] = useState(false)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    let active = true
    fail(false)
    getMaterials().then(result => { if (active) setRows(result) })
      .catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [revision])
  return { rows, failed, refresh }
}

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
