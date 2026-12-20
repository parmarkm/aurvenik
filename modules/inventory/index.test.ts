import { expect, test } from 'vitest'
import { inventoryPrompt, inventorySchema, measuredInventorySchema, materialNeeds } from '../../shared/inventory'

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

test('PUR-05 counts and disposal accept precise mass while rejecting fractional units and unmeasurable amounts', () => {
  const input = inventoryPrompt('Dispose 501 mg of Flour because expired')
  expect(input).toMatchObject({ kind: 'ingredient', quantity: 0.501 })
  expect(inventoryPrompt('Count 0.501 g of Flour because closing')).toMatchObject({ quantity: 0.501 })
  expect(inventoryPrompt('Count 0.000501 kg of Flour because closing')).toMatchObject({ quantity: 0.501 })
  expect(inventoryPrompt('Dispose 0.1 units of Bag because torn')).toBeUndefined()
  expect(inventoryPrompt('Count 0.0001 g of Flour because closing')).toBeUndefined()
  const report = { ...input, operationId: crypto.randomUUID(), revision: '1' }
  expect(inventorySchema.safeParse(report).success).toBe(false)
  expect(measuredInventorySchema.parse(report)).toEqual(report)
  expect(measuredInventorySchema.safeParse({ ...report, quantity: 0.0001 }).success).toBe(false)
  expect(measuredInventorySchema.safeParse({ ...report, kind: 'packaging' }).success).toBe(false)
})
