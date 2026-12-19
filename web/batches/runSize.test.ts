import { expect, test } from 'vitest'
import { catalog } from '../../shared/catalog'
import { available, minimumDraft, planDraft, type Basis } from './model'
import { neighbors } from './RecipeQuantity'
import { startIssue } from './runSize'
import { deductionUnits } from '../../shared/recipeYield'

const data: Basis = {
  menu: { revision: 1, products: catalog.map(item => ({ ...item, active: true })) },
  today: '2026-12-29',
  recipes: ['bread', 'coffee'].map(productId => ({ productId, revision: 1, ingredients: [], yieldUnits: 8 })),
}

test('opening from a bakery recipe starts at one whole mix and café recipes remain off the production list', () => {
  expect(available(data).map(item => item.id)).toEqual(['bread'])
  expect(planDraft(data, undefined, 'bread')).toEqual({ productId: 'bread', quantity: '8', days: '' })
  expect(minimumDraft(data, 'coffee')).toEqual({ productId: '', quantity: '' })
})

test('a proposed count stays editable until the baker chooses a whole mix', () => {
  const suggestion = { productId: 'bread', quantity: 10, days: 7, menuRevision: 1, recipeRevision: 1, manufactured: data.today }
  expect(planDraft(data, suggestion)).toEqual({ productId: 'bread', quantity: '10', days: '7' })
  expect(neighbors(10, 8, 999)).toEqual({ previous: 8, next: 16 })
  expect(neighbors(8, 8, 8)).toEqual({ previous: undefined, next: undefined })
  expect(neighbors(999, 8, 999)).toEqual({ previous: 992, next: undefined })
  expect(neighbors(0, 8, 999)).toEqual({ previous: undefined, next: 8 })
})

test('partial starts use complete recipes, direct output uses the whole plan and old snapshots retain old rules', () => {
  const legacy = { quantity: 16, yieldUnits: 8 }
  const plan = { ...legacy, recipeRuns: 2 }
  expect(startIssue(plan, 8)).toBeUndefined()
  expect(startIssue(plan, 10)).toContain('whole recipes')
  expect(startIssue(plan, 24)).toContain('planned quantity')
  expect(deductionUnits(plan, 15)).toBe(16)
  expect(startIssue(legacy, 10)).toBeUndefined()
  expect(deductionUnits(legacy, 15)).toBe(15)
})
