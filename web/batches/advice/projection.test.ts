import { expect, test } from 'vitest'
import type { AdviceBook, AdviceRow } from '../../../shared/advice/types'
import { canDraft, choice, selectedProduct, targetValue } from './projection'

const bread: AdviceRow = {
  productId: 'bread', name: 'Sourdough Loaf', mode: 'batch', yieldUnits: 8, recipeRevision: 1,
  bakery: 0, outlet: 0, inTransit: 0, reserved: 0, planned: 0, inProgress: 0, waste: 0,
  target: 10, gap: 10, quantity: 16, canMake: 8, lines: [], findings: ['shortage'],
  demand: { expected: 10, soldToday: 0, recent: 10, previous: 8, days: 18, sellingDays: 17, confidence: 'medium' },
}
const cafe: AdviceRow = { ...bread, productId: 'coffee', name: 'Cappuccino', mode: 'made-to-order', findings: ['cafe'] }
const book: AdviceBook = {
  revision: 'test', today: '2026-12-19', asOf: '2026-12-19T12:00:00Z', menuRevision: 1, rows: [bread, cafe],
}

test('open the first priority by default but never guess a requested or removed product', () => {
  expect(selectedProduct(book)).toBe('bread')
  expect(selectedProduct(book, undefined, '  CAPPUCCINO  ')).toBe('coffee')
  expect(selectedProduct(book, undefined, 'Capp')).toBeUndefined()
  expect(selectedProduct(book, 'missing')).toBeUndefined()
  expect(selectedProduct({ ...book, rows: [cafe, bread] }, 'bread')).toBe('bread')
})

test('target changes accept whole-day simulations including zero only within service limits', () => {
  expect(targetValue('0')).toBe(0)
  expect(targetValue('9999')).toBe(9999)
  for (const text of ['', '10000', '2.5', '1e2', '-1', '+1', ' ']) expect(targetValue(text)).toBeUndefined()
})

test('the draft action uses feasible whole bakery mixes only', () => {
  expect(canDraft(bread)).toBe(true)
  expect(canDraft(cafe)).toBe(false)
  expect(canDraft({ ...bread, yieldUnits: undefined })).toBe(false)
  for (const canMake of [0, -8, 10, 1000]) expect(canDraft({ ...bread, canMake })).toBe(false)
})

test('shortage notices for new needs and existing plans take precedence over a draft', () => {
  expect(choice(bread)).toMatchObject({ summary: 'Check materials', alert: true })
  const pendingShortages = [{ kind: 'ingredient' as const, name: 'Wheat flour', quantity: 100 }]
  expect(choice({ ...bread, pendingShortages })).toMatchObject({ summary: 'Check pending plans', alert: true })
  expect(choice(cafe)).toMatchObject({ summary: 'Café · Made to order', alert: false })
})
