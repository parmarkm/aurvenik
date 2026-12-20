import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { materialPrompt } from './materialPrompt'

const create = 'Add ingredient Malted flour, category Flours, code ING-MALT, HSN 1101, GTIN 4006381333931, ' +
  'reorder 500 g, lead 2 days, shelf life 30 days, cover 7 days, safety 1 day'

test('all material profile fields share screen validation and preserve leading zeroes', () => {
  const draft = {
    action: 'add', kind: 'ingredient', name: 'Malted flour',
    fields: {
      category: 'Flours', code: 'ING-MALT', hsn: '1101', gtin: '4006381333931',
      reorderLevel: 500, leadDays: 2, shelfLifeDays: 30, coverDays: 7, safetyDays: 1,
    },
  }
  expect(materialPrompt(create)).toEqual(draft)
  expect(materialPrompt(create.replace('1101', '0101'))).toMatchObject({ fields: { hsn: '0101' } })
  expect(checkRoute('', create, 'chef')).toEqual({ destination: 'inventory' })
  expect(checkRoute('/order', create, 'chef')).toEqual({ invalid: true })
  expect(() => checkRoute('', create, 'cashier')).toThrow(/account/)
})

test('a profile edit distinguishes explicit clearing, omitted fields and zeroes', () => {
  const result = materialPrompt('Edit material ING-0001, reorder 500 g, lead 0 days, clear safety')
  expect(result).toStrictEqual({
    action: 'edit', item: 'ING-0001', reorderKind: 'ingredient', fields: { reorderLevel: 500, leadDays: 0, safetyDays: undefined },
  })
  expect(materialPrompt('Edit material SLEEVE, reorder 0 units')).toMatchObject({ reorderKind: 'packaging', fields: { reorderLevel: 0 } })
  expect(materialPrompt('Add packaging Pastry sleeve, category Wraps, reorder 50 units')).toMatchObject({
    action: 'add', kind: 'packaging', name: 'Pastry sleeve', fields: { category: 'Wraps', reorderLevel: 50 },
  })
})

test.each([
  'code MAT-01', 'category Flour', 'reorder 500', 'reorder 500 l', 'reorder 10 g, reorder 20 g',
  'clear lead, lead 1 day', 'GTIN 4006381333932', 'shelf life 0 days', 'lead 91 days', 'safety 31 days',
  'cover 0 days', 'HSN 112', 'code A-1 and save', 'unknown 5', 'lead 3 days, also receive 6 units',
])('decline invalid or ambiguous edits as a whole · %s', fields => {
  const request = 'Edit material ING-0001, ' + fields
  expect(materialPrompt(request)).toBeUndefined()
  expect(checkRoute('', request, 'chef')).toEqual({ invalid: true })
})

test.each([
  'Add ingredient Eggs, reorder 8 units', 'Add packaging Box, reorder 500 g', 'Add ingredient Sugar, clear GTIN',
])('a new material requires values with matching units · %s', text => {
  expect(materialPrompt(text)).toBeUndefined()
})
