import { expect, test } from 'vitest'
import { setIngredientMass } from './set-ingredient-mass'

test.each([
  { id: 'egg', name: 'Egg', grams: 250, target: 300 },
  { id: 'flour', name: 'Flour', grams: 500, target: 450 },
])('setting $name to $target g preserves its ID and the original line', ({ id, name, grams, target }) => {
  const original = Object.freeze({ id, name, grams })
  const updated = setIngredientMass(original, target)
  expect(updated).toEqual({ id, name, grams: target })
  expect(original).toEqual({ id, name, grams })
  expect(setIngredientMass(updated, target)).toEqual(updated)
})
