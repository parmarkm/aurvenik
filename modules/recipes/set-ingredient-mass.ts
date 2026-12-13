import type { Ingredient } from '../../shared/recipes'

// Both quantities are validated whole grams. Always set the absolute target.
export function setIngredientMass(line: Readonly<Ingredient>, grams: number): Ingredient {
  return { ...line, grams }
}
