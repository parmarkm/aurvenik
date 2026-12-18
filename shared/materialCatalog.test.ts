import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { findMaterial, gtinSchema, materialByCode, newMaterialSchema, type MaterialItem } from './materialCatalog'

const details = { name: 'House blend', category: 'Beverages', kind: 'ingredient' as const }
const input = { ...details, operationId: randomUUID() }
const item: MaterialItem = { ...details, code: 'BEV-01', gtin: '4006381333931', source: 'custom' }

test('normalises the item code and label while keeping leading digits and a zero threshold', () => {
  const fields = { code: ' bev-01 ', name: ' House   blend ', hsn: '090121', gtin: '04006381333931', reorderLevel: 0 }
  expect(newMaterialSchema.parse({ ...input, ...fields })).toEqual({ ...input, ...fields, code: 'BEV-01', name: 'House blend' })
})

test.each([
  { code: 'x y' }, { code: 'X'.repeat(33) }, { category: ' ' }, { name: '👀' }, { kind: 'product' },
  { quantity: 50 }, { actor: 'owner' }, { hsn: '123' }, { hsn: '1234567' }, { gtin: '4006381333932' },
  { gtin: '00000000' }, { gtin: '12-34' }, { reorderLevel: -1 }, { reorderLevel: 0.1 }, { reorderLevel: 100_000_001 },
])('rejects invalid or unexpected catalogue inputs %j', fields => {
  expect(newMaterialSchema.safeParse({ ...input, ...fields }).success).toBe(false)
})

test.each(['96385074', '036000291452', '4006381333931', '04006381333931'])('validates the GS1 check digit for %s', value => {
  expect(gtinSchema.parse(value)).toBe(value)
  expect(gtinSchema.safeParse(value.slice(0, -1) + '0').success).toBe(false)
})

test('search resolves an exact name, SKU or GTIN but refuses different kinds, partial names or ambiguous references', () => {
  const items = [item]
  for (const value of [' HOUSE   BLEND ', 'ｂｅｖ-01', '4006381333931', '04006381333931']) {
    expect(findMaterial(items, 'ingredient', value)).toBe(item)
    expect(findMaterial(items, 'packaging', value)).toBeUndefined()
  }
  expect(materialByCode(items, 'House blend')).toBeUndefined()
  expect(materialByCode(items, 'bev-01')).toBe(item)
  expect(materialByCode(items, '04006381333931')).toBe(item)
  expect(findMaterial(items, 'ingredient', 'blend')).toBeUndefined()
  const duplicate: MaterialItem = { ...details, name: 'Bev-01', code: 'LEG-1', source: 'existing' }
  expect(findMaterial([item, duplicate], 'ingredient', 'BEV-01')).toBeUndefined()
})
