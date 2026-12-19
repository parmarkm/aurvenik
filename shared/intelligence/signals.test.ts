import { expect, test } from 'vitest'
import { productionForecast } from '../advice/forecast'
import type { ProductInput } from '../advice/types'
import type { MaterialItem } from '../materialCatalog'
import { forecast, type Outlook } from '../planning/forecast'
import { intelligenceSignals } from './signals'

const today = '2026-12-19'
const milk = { kind: 'ingredient' as const, name: 'Milk' }
const item: MaterialItem = { ...milk, source: 'starter', category: 'Dairy', code: 'ING-1' }
const sales = [{ day: '2026-12-18', quantity: 10 }]
const recipe = { productId: 'bread', revision: 1, yieldUnits: 5, ingredients: [{ id: 'milk', name: 'Milk', grams: 100 }] }

function product(changes: Partial<ProductInput> = {}, available = 1000) {
  const balance = { ...milk, key: 'milk', available, onHand: available, used: 0, received: available, adjusted: 0, pending: 0, disposed: 0 }
  return productionForecast({
    today, asOf: today, menuRevision: 0, periods: [], bills: [], pendingNeeds: [], balances: [balance],
    products: [{
      productId: 'bread', name: 'Bread', mode: 'batch', bakery: 0, outlet: 0, reserved: 0, inTransit: 0,
      planned: 0, inProgress: 0, waste: 0, sales, recipe, ...changes,
    }],
  })[0]
}

function book(changes: Partial<Outlook> = {}) {
  const input = {
    items: [item], bills: [], settlements: [], procurement: [], calendar: { periods: [], revision: 0 },
    view: { balances: [], movements: [], reviews: [], revision: 'demo' },
  }
  const report = forecast(input, { today, sales: [], plans: [], linkedCodes: [item.code] })
  Object.assign(report.rows[0], changes)
  return { items: input.items, forecast: report }
}

function signal(changes: Partial<ProductInput>, available?: number) {
  return intelligenceSignals([product(changes, available)], book())[0]
}

test('an unstocked catalog and a new menu generate no speculative checks', () => {
  expect(signal({ recipe: undefined, sales: [] })).toBeUndefined()
  expect(signal({ outlet: 10, waste: 1 })).toBeUndefined()
  expect(signal({ mode: 'made-to-order' })).toBeUndefined()
  expect(signal({ sales: [{ day: today, quantity: 1 }] })).toBeUndefined()
})

test('one actionable check per product prioritises saved plans, then current outlet needs', () => {
  const need = { ...milk, quantity: 100 }
  const row = product({ planned: 5, bakery: 1 }, 0)
  const signals = intelligenceSignals([{ ...row, pendingShortages: [need], findings: ['pendingShortage', ...row.findings] }], book())
  expect(signals).toMatchObject([{ urgent: true, id: 'bread', reason: 'Existing plans short' }])
  expect(signal({ bakery: 3, inTransit: 1 }, 0)).toMatchObject({ urgent: true, reason: 'Replenish outlet' })
  expect(signal({ bakery: 10, outlet: 1, inTransit: 5, reserved: 2 })?.detail).toContain('Request 2 units')
  expect(signal({ mode: 'made-to-order' }, 1)?.detail).toBe('Supplies cover 0 of 10 servings. Short by 199 g Milk.')
  expect(signal({ mode: 'made-to-order' }, 1)).toMatchObject({ urgent: true, reason: 'Materials short' })
})

test('only bakery sales above forecast with no free outlet units trigger a demand warning', () => {
  const demand = [...sales, { day: today, quantity: 11 }]
  expect(signal({ sales: demand })).toMatchObject({ reason: 'Sales above forecast', urgent: true })
  expect(signal({ sales: demand, bakery: 1 })?.detail).toContain('bakery transfer')
  expect(signal({ sales: demand, inTransit: 2 })?.detail).toContain('incoming')
  expect(signal({ sales: demand, outlet: 1 })).toBeUndefined()
  expect(signal({ sales: demand, mode: 'made-to-order' })).toBeUndefined()
  expect(signal({ sales: [...sales, { day: today, quantity: 10 }] })).toBeUndefined()
})

test('waste and surplus checks precede additional bakery mixes, with no misleading café drafts', () => {
  expect(signal({ waste: 1 })?.reason).toBe('Recent waste')
  expect(signal({ outlet: 2 })?.reason).toBe('Extra units')
  expect(signal({})?.detail).toContain('2 recipes for 10 units')
  expect(signal({ recipe: undefined })?.reason).toBe('Check recipe')
  expect(signal({ mode: 'made-to-order', waste: 1 })).toBeUndefined()
})

test('expired quantities take priority over overdue deliveries, then expiry risks', () => {
  const { pending } = book().forecast.rows[0]
  const risk = { expiring: 2.1, firstLoss: today }
  const delivery = { ...risk, pending: { ...pending, overdue: 200 } }
  const both = book({ ...delivery, expired: 10 })
  expect(intelligenceSignals([], both)).toMatchObject([{ urgent: true, reason: 'Expired stock', id: item.code }])
  expect(intelligenceSignals([], book(delivery))[0].detail).toContain('200 g')
  expect(intelligenceSignals([], book(risk))[0].detail).toContain('3 g')
  expect(intelligenceSignals([], { ...both, items: [] })).toEqual([])
})

test('covered shortages advise follow-up and low stock requires an explicit threshold', () => {
  const { plan } = book().forecast.rows[0]
  const covered = { ...plan, urgent: true, shortage: today, covered: true }
  expect(intelligenceSignals([], book({ plan: covered }))[0].detail).toContain('Confirm outstanding deliveries')
  const future = { ...plan, shortage: '2027-01-01', orderBy: '2026-12-29' }
  expect(intelligenceSignals([], book({ plan: future }))[0]).toMatchObject({ urgent: false, reason: 'Upcoming shortage' })
  const low = book()
  low.items = [{ ...item, reorderLevel: 200 }]
  expect(intelligenceSignals([], low)[0].reason).toBe('Low stock')
})

test('urgent checks come first with stable ID ties, no upstream changes or private financial fields', () => {
  const products = [product({ productId: 'b' }), product({ productId: 'a' })]
  const materials = book({ expired: 5 })
  const original = structuredClone({ products, materials })
  const result = intelligenceSignals(products, materials)
  expect(result.map(row => row.id)).toEqual([item.code, 'a', 'b'])
  expect(intelligenceSignals(products.toReversed(), materials)).toEqual(result)
  expect({ products, materials }).toEqual(original)
  for (const row of result) {
    expect(Object.keys(row).sort()).toEqual(['detail', 'id', 'kind', 'name', 'reason', 'urgent'])
  }
})
