import { expect, test } from 'vitest'
import type { MaterialBill } from '../materialBills'
import type { InventoryBalance, MaterialNeed } from '../inventory'
import { productionForecast } from './forecast'
import { reason } from './reason'
import type { AdviceInputs, ProductInput } from './types'

const today = '2026-12-19'
const ingredient = { name: 'Milk', kind: 'ingredient' as const }
const recipe = {
  productId: 'roll', revision: 3, yieldUnits: 6,
  ingredients: [{ id: 'milk', name: 'Milk', grams: 300 }],
}

function item(changes: Partial<ProductInput> = {}): ProductInput {
  return {
    productId: 'roll', mode: 'batch', name: 'Milk roll', bakery: 0, outlet: 0, reserved: 0, inTransit: 0,
    inProgress: 0, planned: 0, waste: 0, sales: [{ day: '2026-12-18', quantity: 14 }], recipe, ...changes,
  }
}

function balance(available: number): InventoryBalance {
  return { ...ingredient, available, key: 'milk', pending: 0, onHand: available, used: 0, disposed: 0, received: available, adjusted: 0 }
}

function input(products: ProductInput[], milk = 1500): AdviceInputs {
  return { today, asOf: today + 'T06:00:00Z', products, menuRevision: 1, periods: [],
    balances: [balance(milk)], pendingNeeds: [], bills: [] }
}

test('paid units, eligible supply and pending output are counted once before rounding up to complete recipes', () => {
  const product = item({ outlet: 3, bakery: 2, reserved: 1, inTransit: 1, planned: 2, inProgress: 1, waste: 3 })
  product.sales.push({ day: today, quantity: 2 })
  const record = input([product])
  const previous = structuredClone(record)
  const [advice] = productionForecast(record)
  expect(advice).toMatchObject({ target: 14, gap: 2, quantity: 6, canMake: 6 })
  expect(advice.findings).toContain('transfer')
  expect(advice.findings).toContain('surplus')
  expect(advice.findings).toContain('waste')
  expect(reason(advice, 'transfer')).toContain('Request 2 units')
  expect(advice.cost).toBeUndefined()
  expect(productionForecast(record)).toEqual([advice])
  expect(record).toEqual(previous)
})

test('saved plans, then café portions and larger gaps draw on the same limited stock', () => {
  const coffee = item({ productId: 'latte', mode: 'made-to-order', sales: [{ day: '2026-12-18', quantity: 2 }],
    recipe: { ...recipe, productId: 'latte', yieldUnits: 2, ingredients: [{ id: 'milk', name: 'Milk', grams: 241 }] } })
  const other = item({ productId: 'bun', sales: [{ day: '2026-12-18', quantity: 5 }] })
  const data = input([other, item(), coffee], 1042)
  data.pendingNeeds.push({ ...ingredient, quantity: 200 })
  const rows = productionForecast(data)
  expect(rows.find(r => r.productId === 'latte')).toMatchObject({ canMake: 2, lines: [{ quantity: 242, committed: 200 }] })
  expect(rows.find(r => r.productId === 'roll')).toMatchObject({ canMake: 12, lines: [{ committed: 442, short: 300 }] })
  expect(rows.find(r => r.productId === 'bun')).toMatchObject({ canMake: 0, lines: [{ committed: 1042, short: 300 }] })
  expect(productionForecast({ ...data, products: data.products.toReversed() })).toEqual(rows)
})

test('a plan can cover demand on paper but still lack ingredients', () => {
  const pendingNeeds: MaterialNeed[] = [{ ...ingredient, quantity: 900 }]
  const [row] = productionForecast({ ...input([item({ planned: 18, plannedNeeds: pendingNeeds })], 700), pendingNeeds })
  expect(row).toMatchObject({ gap: 0, canMake: 0, pendingShortages: [{ name: 'Milk', quantity: 200 }] })
  expect(row.findings).toContain('pendingShortage')
  expect(row.findings).not.toContain('covered')
})

test('unknown recipes and empty history cannot create fictitious demand or available output', () => {
  const data = input([item({ recipe: undefined, sales: [] })])
  expect(productionForecast(data)[0]).toMatchObject({ target: 0, canMake: 0, demand: { confidence: 'low' } })
  const [row] = productionForecast(data, { productId: 'roll', target: 14 })
  expect(row).toMatchObject({ target: 14, gap: 14, canMake: 0, lines: [] })
  expect(row.findings).toContain('recipe')
  expect(productionForecast(data)[0].target).toBe(0)
})

test('one draft is capped at 999 units without breaking a recipe, and packaging limits a run', () => {
  const data = input([item()], 100_000)
  const scenario = { productId: 'roll', target: 1000 }
  expect(productionForecast(data, scenario)[0]).toMatchObject({ quantity: 1002, canMake: 996 })
  data.products[0].recipe = { ...recipe, packaging: [{ name: 'Milk', units: 1 }] }
  expect(productionForecast(data)[0]).toMatchObject({ canMake: 0, lines: [{ short: 0 }, { kind: 'packaging', short: 18 }] })
})

function bill(invoiceDate: string, quantity: number, amount: number): MaterialBill {
  const line = { ...ingredient, code: 'ING-1', receiptId: 'lot', quantity, amount, tax: 100 }
  return { operationId: 'test', invoiceNumber: 'test', supplier: 'test', invoiceDate, lines: [line],
    receivedAt: today, receivedBy: 'chef', subtotal: amount, tax: 100, total: amount + 100 }
}

test('latest invoice day weights prices by quantity before tax and incomplete costs stay unknown', () => {
  const data = input([item()])
  data.bills = [bill(today, 100, 1000), bill('2026-12-18', 200, 100), bill(today, 300, 5000)]
  expect(productionForecast(data)[0]).toMatchObject({ cost: 13500, lines: [{ invoiceDate: today, quantity: 900 }] })
  data.balances = [balance(600)]
  expect(productionForecast(data)[0]).toMatchObject({ cost: 13500, canMake: 12, draftCost: 9000 })
  data.products[0].recipe = { ...recipe, packaging: [{ name: 'Wrap', units: 1 }] }
  const [row] = productionForecast(data)
  expect(row.cost).toBeUndefined()
  expect(row.findings).toContain('costUnknown')
})
