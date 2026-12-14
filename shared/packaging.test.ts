import { expect, test } from 'vitest'
import { packagingPrompt } from './packaging'
import { recipeChangeSchema, validateRecipeChange } from './recipes'

const line = { name: 'Label', units: 1 }

test('packaging lines require a saved recipe, distinct names and whole positive units', () => {
  expect(() => validateRecipeChange(undefined, { action: 'packaging', packaging: [line] })).toThrow('Save the recipe')
  for (const packaging of [[line, { ...line, name: ' LABEL ' }], [{ ...line, units: 0 }], [{ ...line, units: 0.5 }]]) {
    expect(recipeChangeSchema.safeParse({ action: 'packaging', packaging }).success).toBe(false)
  }
})

test.each(['0 Labels', '1.5 Bags', '1 Label and 2 Bags', '1 Label, 2 Bags'])(
  'declines ambiguous or invalid packaging requests for %s', name => {
    expect(packagingPrompt('Set packaging for Sourdough Loaf to ' + name + ' per unit')).toBeUndefined()
  },
)
