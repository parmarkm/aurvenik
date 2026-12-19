import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { Recipe } from '../../shared/recipes'
import { manual, review, suggested, type Fields } from './draft'
import { portion, proposedRecipe, yieldHint } from './portion'
import { library } from './useRecipes'
import { RecipeStock } from './RecipeStock'
import { RecipeDetails } from './Book'

const product = { id: 'muffin', name: 'Muffin', category: 'Bakery', price: 2000, active: true }
const ingredients = [{ name: 'Milk', grams: 241, id: 'milk' }]
const recipe: Recipe = {
  productId: product.id, revision: 2, ingredients, yieldUnits: 2, packaging: [{ name: 'Paper cup', units: 1 }],
}

const draft = (units: string): Fields['draft'] => ({ action: 'create', units, lines: [{ name: 'Milk', grams: '241' }] })

test('a generated and a manual recipe save the same reviewed ingredient totals and unit count', () => {
  const editor = manual({ product }, 5)
  expect(editor.draft).toMatchObject({ units: '1' })
  const change = { action: 'create' as const, yieldUnits: 6, ingredients: [{ name: 'Milk', grams: 241 }] }
  const ai = suggested([{ product }], 5, { productId: product.id, menuRevision: 5, revision: 0, change })
  expect(ai.draft).toEqual(draft('6'))
  expect(review(editor, ai.draft).change).toEqual(change)
  expect(review(editor, draft('6')).change).toEqual(change)
  expect(review(editor, draft('1')).change).toEqual({ ...change, yieldUnits: 1 })
})

test.each(['', '-1', '1.5', '0', '1000'])('reject invalid yield "%s" before review', units => {
  expect(() => review(manual({ product }, 5), draft(units))).toThrow(/1 to 999/)
})

test('a bakery uses the full recipe, while a café sale can use a single serving including packaging', () => {
  const before = structuredClone(recipe)
  expect(portion(recipe, false)).toMatchObject({ quantity: 2, needs: [{ quantity: 241 }, { quantity: 2 }] })
  expect(portion(recipe, true)).toMatchObject({ quantity: 1, needs: [{ quantity: 121 }, { quantity: 1 }] })
  const revised = proposedRecipe(recipe, { action: 'yield', units: 4 })
  expect(portion(revised!, true)).toMatchObject({ quantity: 1, needs: [{ quantity: 61 }, { quantity: 1 }] })
  expect(portion({ ...recipe, yieldUnits: undefined }, false)).toBeUndefined()
  expect(recipe).toEqual(before)
})

test('weight and packaging previews use the proposed quantities and keep a saved recipe unchanged', () => {
  const updated = proposedRecipe(recipe, { action: 'set', ingredientId: 'milk', expectedGrams: 241, grams: 290 })
  const removed = proposedRecipe(recipe, { action: 'packaging', packaging: [] })
  expect(portion(updated!, false)?.needs[0].quantity).toBe(290)
  expect(portion(removed!, true)?.needs).toHaveLength(1)
  expect(portion(recipe, true)?.needs.map(item => item.quantity)).toEqual([121, 1])
})

test('exclude purchased and inactive items, retaining recipes with the legacy bakery rule', () => {
  const bought = { ...product, id: 'buy', stockMode: 'purchased' as const }
  const hidden = { ...product, id: 'hidden', active: false }
  const products = [bought, hidden, product]
  expect(library({ revision: 1, products }, [recipe])).toEqual([{ product, recipe }])
})

function details(cafe: boolean) {
  const card = { product: { ...product, stockMode: cafe ? 'made-to-order' as const : 'batch' as const }, recipe }
  const stock = { loading: false, items: [], balances: [
    { name: 'Milk', key: 'milk', kind: 'ingredient' as const,
      onHand: 250, received: 250, available: 121, used: 0, pending: 129, adjusted: 0, disposed: 0 },
  ] }
  const unused = () => { throw new Error('No stock writes or navigation') }
  const actions = { open: unused, editYield: unused, editPackaging: unused, openBatch: unused }
  return renderToStaticMarkup(createElement(RecipeStock.Provider, { value: stock },
    createElement(RecipeDetails, { card, ...actions })))
}

test('a saved bakery recipe can open a batch. Café details check one paid serving only', () => {
  const bakery = details(false)
  expect(bakery).toContain('Plan batch')
  expect(bakery).toContain('120 g short')
  expect(bakery).toContain('2 units short')
  const cafe = details(true)
  expect(cafe).not.toContain('Plan batch')
  expect(cafe).toContain('1 unit short')
  expect(cafe).toContain('121 g needed')
  expect(cafe).not.toContain('120 g short')
  expect(yieldHint(999, false)).not.toContain('1998')
})
