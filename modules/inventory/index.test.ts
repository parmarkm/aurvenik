import { expect, test } from 'vitest'
import { inventoryPrompt, inventorySchema, materialNeeds } from '../../shared/inventory'

test('usage rounds grams up by yield and packaging scales per finished item', () => {
  const recipe = { ingredients: [{ name: 'Flour', grams: 500 }], packaging: [{ name: 'Bag', units: 2 }] }
  const bag = { name: 'Bag', kind: 'packaging', quantity: 10 }
  expect(materialNeeds(recipe, 5)).toEqual([bag])
  expect(materialNeeds({ ...recipe, yieldUnits: 3 }, 5)).toEqual([
    { name: 'Flour', kind: 'ingredient', quantity: 834 }, bag,
  ])
})

test('zero counts are allowed and disposal needs a positive quantity and a reason', () => {
  const count = inventoryPrompt('Count 0 g of Flour because shelf empty')
  expect(count).toEqual({ action: 'count', kind: 'ingredient', name: 'Flour', quantity: 0, reason: 'shelf empty' })
  const report = { ...count, operationId: crypto.randomUUID(), revision: '1' }
  expect(inventorySchema.parse(report)).toEqual(report)
  expect(inventorySchema.safeParse({ ...report, action: 'dispose' }).success).toBe(false)
  expect(inventoryPrompt('Dispose 0 units of Bag because torn')).toBeUndefined()
  expect(inventoryPrompt('Dispose 1 unit of Bag')).toBeUndefined()
  expect(inventoryPrompt('Dispose 1 unit of Bag because torn')).toMatchObject({ kind: 'packaging', quantity: 1 })
  expect(inventoryPrompt('Approve packaging Bag')).toEqual({ action: 'approve', kind: 'packaging', name: 'Bag' })
})
