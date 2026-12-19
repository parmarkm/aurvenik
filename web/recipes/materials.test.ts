import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { MaterialItem } from '../../shared/materialCatalog'
import { suggestions } from '../materials/MaterialPicker'
import { manual, review, suggested, type Fields } from './draft'
import { availableText, resolveRecipe } from './materials'
import { RecipeStock, StockReference } from './RecipeStock'

const flour: MaterialItem = { code: 'ING-0012', kind: 'ingredient', name: 'Wheat flour', category: 'Flour', source: 'starter' }
const bag: MaterialItem = {
  code: 'MAT-0002', kind: 'packaging', name: 'Bread bag', gtin: '4006381333931', category: 'Bags', source: 'custom',
}
const items = [flour, bag]
const product = { id: 'loaf', name: 'Loaf', price: 5000, active: true, category: 'Bakery' }
const create = (...names: string[]): Fields['draft'] => ({
  action: 'create', units: '1', lines: names.map(name => ({ name, grams: '500' })),
})

test('name and code lead to a single canonical ingredient for manual and suggested drafts', () => {
  const editor = manual({ product }, 1)
  const expected = { action: 'create', yieldUnits: 1, ingredients: [{ name: flour.name, grams: 500 }] }
  const ai = suggested([{ product }], 1, {
    productId: product.id, menuRevision: 1, revision: 0,
    change: { action: 'create', ingredients: [{ name: flour.code, grams: 500 }] },
  })
  for (const draft of [create('ING-0012'), create('wheat   flour'), ai.draft]) {
    const resolved = resolveRecipe(draft, items)
    expect(resolveRecipe(resolved, items)).toEqual(resolved)
    expect(review(editor, resolved).change).toEqual(expected)
  }
  expect(ai.draft).toEqual(create(flour.code))
})

test('packaging accepts a padded GTIN without allowing an ingredient code in a packaging line', () => {
  const code = (name: string): Fields['draft'] => ({ action: 'packaging', lines: [{ name, units: '1' }] })
  expect(resolveRecipe(code('04006381333931'), items)).toEqual(code(bag.name))
  expect(() => resolveRecipe(code(flour.code), items)).toThrow('ingredient stock')
})

test('review rejects duplicate aliases, another material type and unknown codes but allows new ingredients', () => {
  const draft = resolveRecipe(create(flour.name, flour.code), items)
  expect(() => review(manual({ product }, 1), draft)).toThrow('one line per ingredient')
  expect(() => resolveRecipe(create(bag.code), items)).toThrow('packaging stock')
  expect(() => resolveRecipe(create('ING-9999'), items)).toThrow('Check the material code')
  expect(resolveRecipe(create('Spiced starter'), items)).toEqual(create('Spiced starter'))
})

test('search is limited, filtered by kind and brings an exact code or GTIN to the top', () => {
  const first = Array.from({ length: 15 }, (_, n) => ({ ...flour, name: 'Wheat flour ' + n, code: 'ING-1' + n }))
  const source = [...first, ...items]
  const byName = suggestions({ items: source, kind: 'ingredient', value: 'WHEAT FLOUR' })
  expect(byName).toHaveLength(12)
  expect(byName[0]).toBe(flour)
  expect(suggestions({ items, kind: 'packaging', value: '400638' })).toEqual([bag])
  expect(suggestions({ items, kind: 'ingredient', value: 'MAT-' })).toEqual([])
  expect(suggestions({ items, kind: 'ingredient', value: 'ing-00' })).toEqual([flour])
})

test('details show available stock instead of on-hand, while an unavailable count stays unknown', () => {
  const balances = [{
    kind: flour.kind, name: flour.name, key: 'wheat flour', received: 500, disposed: 0, adjusted: 0,
    used: 120, pending: 30, onHand: 380, available: 350,
  }]
  expect(availableText(undefined, flour.kind, flour.name)).toBe('Stock unavailable')
  expect(availableText(balances, bag.kind, flour.name)).toBe('0 units available')
  const stock = { items, balances, loading: false, openMaterial: () => { throw new Error('Read-only details') } }
  const render = (name: string) => renderToStaticMarkup(createElement(RecipeStock.Provider, { value: stock },
    createElement(StockReference, { name, kind: flour.kind, link: true })))
  expect(render(flour.name)).toContain('ING-0012 · 350 g available')
  expect(render(flour.name)).toContain('View stock for Wheat flour ING-0012')
  expect(render('Starter')).toContain('Unlisted')
})
