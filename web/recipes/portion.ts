import { materialNeeds, type MaterialRecipe } from '../../shared/inventory'
import type { Recipe, RecipeEdit } from '../../shared/recipes'

export function unitsLabel(units: number) {
  return units + (units === 1 ? ' unit' : ' units')
}

export function yieldHint(units: number, cafe: boolean) {
  if (cafe) return 'Each order uses the servings sold. Ingredient totals round up to whole grams per order.'
  if (units === 1) return 'Plan any whole quantity from 1 to 999 units.'
  const next = [1, 2, 3].map(n => units * n).filter(n => n <= 999)
  if (next.length === 1) return 'Only one full recipe fits within the 999-unit batch limit.'
  return 'Plan batches in multiples of ' + units + ' (' + next.join(', ') + (units * 4 <= 999 ? '…' : '') + ').'
}

// Project only the material requirements for review. The store owns revisions and ingredient IDs.
export function proposedRecipe(current: Recipe | undefined, change: RecipeEdit['change']): MaterialRecipe | undefined {
  if (change.action === 'create') return change
  if (!current) return
  if (change.action === 'yield') return { ...current, yieldUnits: change.units }
  if (change.action === 'packaging') return { ...current, packaging: change.packaging }
  const ingredients = current.ingredients.map(item => item.id === change.ingredientId ? { ...item, grams: change.grams } : item)
  return { ...current, ingredients }
}

export function portion(recipe: MaterialRecipe, cafe: boolean) {
  if (!recipe.yieldUnits) return
  const quantity = cafe ? 1 : recipe.yieldUnits
  return { quantity, needs: materialNeeds(recipe, quantity) }
}
