import { z } from 'zod'
import { menuKey } from './products'

export const yieldUnitsSchema = z.int().min(1).max(999)

export function requestedRecipeYield(prompt: string) {
  const match = /^set recipe yield for (.+) to (\d{1,3}) units?[.!]?$/iu.exec(menuKey(prompt))
  if (!match) return undefined
  const units = yieldUnitsSchema.safeParse(Number(match[2]))
  return units.success ? { product: match[1], units: units.data } : undefined
}

export function scaledGrams(grams: number, quantity: number, yieldUnits: number) {
  return Math.ceil(grams * quantity / yieldUnits)
}

// The baker mixes complete recipe runs. Yield loss changes finished stock,
// never the number of mixes that already consumed ingredients.
export function batchQuantityIssue(quantity: number, yieldUnits?: number) {
  if (!yieldUnits) return 'Set the recipe yield in Recipes before planning a batch.'
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) return 'Use a whole quantity from 1 to 999.'
  if (quantity % yieldUnits === 0) return
  const lower = Math.floor(quantity / yieldUnits) * yieldUnits
  const choices = [lower, lower + yieldUnits].filter(value => value > 0 && value <= 999)
  return 'Use whole recipes of ' + yieldUnits + ' units. Try ' + choices.join(' or ') + ' units.'
}

// Direct completion consumes the complete plan. Earlier snapshots retain their reviewed behavior.
export function deductionUnits(plan: { quantity: number; recipeRuns?: number }, actual: number) {
  return plan.recipeRuns ? plan.quantity : actual
}
