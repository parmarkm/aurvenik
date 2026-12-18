import { expect, test } from 'vitest'
import { materialNeeds, type InventoryBalance } from '../../shared/inventory'
import { compareMaterials } from './useMaterialCheck'

const recipe = {
  ingredients: [{ name: 'Flour', grams: 500 }],
  yieldUnits: 8,
  packaging: [{ name: 'Bread bag', units: 1 }],
}

const flour: InventoryBalance = {
  kind: 'ingredient', name: 'Flour', key: 'flour', received: 1000, used: 450, adjusted: 0,
  disposed: 0, pending: 50, onHand: 550, available: 500,
}

test('production compares available grams and packaging against the current run size', () => {
  const bag: InventoryBalance = {
    ...flour, kind: 'packaging', name: 'Bread bag', key: 'bread bag', available: 8,
  }
  const balances = [flour, bag]
  const gaps = (units: number) => compareMaterials(materialNeeds(recipe, units), balances).map(row => row.gap)
  expect(gaps(10)).toEqual([125, 2])
  expect(gaps(8)).toEqual([0, 0])
  expect(gaps(10)).toEqual([125, 2])
})

test('no yield leaves grams untracked and an absent packaging balance means zero available', () => {
  const needs = materialNeeds({ ...recipe, yieldUnits: undefined }, 4)
  const wrongKind = { ...flour, key: 'bread bag', name: 'Bread bag' }
  expect(compareMaterials(needs, [wrongKind])).toEqual([
    { name: 'Bread bag', key: 'bread bag', kind: 'packaging', quantity: 4, available: 0, gap: 4 },
  ])
})

test('a shortage of usable stock cannot be overridden while expired or held stock remains', () => {
  const needs = materialNeeds(recipe, 10)
  expect(compareMaterials(needs, [flour])[0].blocked).toBe(true)
  expect(compareMaterials(needs, [{ ...flour, expired: 50, pending: 0 }])[0].blocked).toBe(true)
  expect(compareMaterials(needs, [{ ...flour, pending: 0 }])[0].blocked).toBeFalsy()
  expect(compareMaterials(materialNeeds(recipe, 8), [flour])[0].blocked).toBeFalsy()
})
