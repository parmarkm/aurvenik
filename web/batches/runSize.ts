import type { BatchPlan } from '../../shared/batches'
import { batchQuantityIssue } from '../../shared/recipeYield'

type Plan = Pick<BatchPlan, 'quantity' | 'yieldUnits' | 'recipeRuns' | 'production'>

export function startIssue(plan: Plan, quantity: number) {
  if (plan.production) return
  if (quantity > plan.quantity) return 'Start no more than the planned quantity.'
  if (!Number.isInteger(quantity) || quantity < 1) return 'Enter a positive whole number of units.'
  if (plan.recipeRuns) return batchQuantityIssue(quantity, plan.yieldUnits)
}
