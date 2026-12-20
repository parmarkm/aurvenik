import type { Recipe } from '../recipes'
import { blankIngredient, blankFormula, type Formula } from './schema'
import { formulaSchema } from './checks'

export function fromLegacy(recipe: Recipe, sku: string, name: string): Formula {
  const raw = recipe.ingredients.map(line => ({
    ...blankIngredient(line.id), material: line.name, quantity: line.grams * 1000, component: 'Base',
  }))
  const packaging = (recipe.packaging ?? []).map((line, i) => ({
    ...blankIngredient('packaging-' + i), component: 'Packaging', material: line.name,
    quantity: line.units * (recipe.yieldUnits ?? 1), unit: 'count' as const, pack: 1,
  }))
  const packing = recipe.packaging?.map(line => line.units + ' × ' + line.name + ' per unit').join('\n') ?? ''
  return {
    ...blankFormula(sku, name), ingredients: [...raw, ...packaging], packing, yieldUnits: recipe.yieldUnits ?? 1,
    description: recipe.yieldUnits ? '' : 'Original yield missing. Review the base yield before use.',
  }
}

// Embed the specific revision’s allocations and their ancestry. Later changes
// to the source cannot alter the candidate or introduce an implicit debit.
export function pinFormula(target: Formula, source: Formula, revision: number, id: string) {
  const pin = { sku: source.sku, revision }
  const name = (part: string) => source.sku + ' r' + revision + (part ? ' · ' + part : '')
  const ingredients = source.ingredients.map((line, index) => ({
    ...line, id: id + '-' + index, component: name(line.component), stepId: '',
    transferFrom: line.transferFrom ? name(line.transferFrom) : '', source: [pin, ...line.source],
  }))
  return formulaSchema.parse({ ...target, ingredients: [...target.ingredients, ...ingredients] })
}
