import { expect, test } from 'vitest'
import { materialCodeSchema } from '../../../shared/materialCatalog'
import { materialKey } from '../../../shared/materials'
import { menuProductSchema } from '../../../shared/products'
import { ingredientInputSchema } from '../../../shared/recipes'
import { starterMaterials } from './index'

test('starter materials have unique, normalised names and fixed, non-conflicting order codes', () => {
  const codes = new Set<string>()
  const names = new Set<string>()
  for (const { code, kind, name, category } of starterMaterials) {
    expect(ingredientInputSchema.shape.name.parse(name)).toBe(name)
    expect(menuProductSchema.shape.category.parse(category)).toBe(category)
    expect(materialCodeSchema.parse(code)).toBe(code)
    expect(code).toMatch(kind === 'ingredient' ? /^ING-\d{4}$/ : /^PKG-\d{4}$/)
    codes.add(materialKey(code))
    names.add(materialKey(name))
  }
  expect(codes.size).toBe(starterMaterials.length)
  expect(names.size).toBe(starterMaterials.length)
  expect([...codes].some(code => names.has(code))).toBe(false)
})

test('existing recipes, café ingredients and transfer packaging keep distinct item codes', () => {
  const items = Object.fromEntries(starterMaterials.map(item => [item.name, item.code]))
  expect(items).toMatchObject({
    'Wheat flour': 'ING-0001', Flour: 'ING-0002', Water: 'ING-0101', Salt: 'ING-0102',
    'Sourdough starter': 'ING-0103', Sugar: 'ING-0201', Egg: 'ING-0301', Butter: 'ING-0307',
    Pineapple: 'ING-0701', 'Coffee beans': 'ING-1001', 'Bread bag': 'PKG-0001', 'Paper cup': 'PKG-0301',
  })
})

test('food references identify specific ingredients and supply neither stock nor supplier metadata', () => {
  for (const item of starterMaterials) {
    expect(Object.keys(item).every(key => ['code', 'kind', 'name', 'category', 'ins', 'ifct'].includes(key))).toBe(true)
    if (item.ins || item.ifct) expect(item.kind).toBe('ingredient')
    if (item.ins) expect(item.ins).toMatch(/^\d{3,4}(?:\([iv]+\))?$/)
    if (item.ifct) expect(item.ifct).toMatch(/^[A-Z]\d{3}$/)
  }
  const find = (name: string) => starterMaterials.find(item => item.name === name)
  expect(find('Baking soda')?.ins).toBe('500(ii)')
  expect(find('Baking powder')?.ins).toBeUndefined()
  expect(find('Maida')?.ifct).toBe('A018')
  expect(find('Atta')?.ifct).toBe('A019')
  expect(find('Pineapple')?.ifct).toBe('E053')
  expect(find('Canned pineapple')?.ifct).toBeUndefined()
})
