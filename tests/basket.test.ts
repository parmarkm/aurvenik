import { expect, it } from 'vitest'
import { BasketError, basketSchema, intentSchema, resolveOrder, setQuantity } from '../shared/basket'
import type { Basket, OrderIntent } from '../shared/basket'
import { catalog } from '../shared/catalog'
import { checkoutSchema } from '../shared/contracts'
import { sum } from '../web/format'

const empty: Basket = { service: 'Dine in', items: [] }
const takeaway: Basket = {
  service: 'Takeaway',
  items: [{ productId: 'coffee', quantity: 2 }, { productId: 'bread', quantity: 1 }],
}

const add = (name: string, quantity = 1) => ({ action: 'add', name, quantity } as const)
function total({ items }: Basket) {
  return sum(items.map(item => ({ ...item, ...catalog.find(p => p.id === item.productId)! })))
}

it('sets exact targets in place and can reapply them without adding extra units', () => {
  const one = setQuantity(empty, 'coffee', 1)
  const two = setQuantity(one, 'coffee', 2)
  expect(setQuantity(two, 'coffee', 2)).toEqual(two)
  expect(setQuantity(one, 'coffee', 0)).toEqual(empty)
  expect(setQuantity(empty, 'coffee', 0)).toEqual(empty)
  expect(one.items[0].quantity).toBe(1)
  expect(empty.items).toEqual([])
})

it('agrees with manual entry for two cappuccinos and one sourdough loaf, takeaway', () => {
  const intent: OrderIntent = {
    operation: 'edit', changes: [add('Cappuccinos', 2), add('sourdough loaf')], service: 'Takeaway',
  }
  const target = resolveOrder(empty, intent, catalog)
  const tapped = setQuantity(setQuantity({ ...empty, service: 'Takeaway' }, 'coffee', 2), 'bread', 1)
  expect(target).toEqual(tapped)
  expect(target).toEqual(takeaway)
  expect(total(target)).toBe(30000)
  expect(resolveOrder(empty, intent, catalog)).toEqual(target)
})

it('corrects the quantity of one item without changing other items or service', () => {
  const intent: OrderIntent = { operation: 'edit', changes: [{ action: 'set', name: 'Cappuccino', quantity: 1 }] }
  const corrected = resolveOrder(takeaway, intent, catalog)
  expect(corrected).toEqual(setQuantity(takeaway, 'coffee', 1))
  expect(total(corrected)).toBe(18000)
  expect(resolveOrder(corrected, intent, catalog)).toEqual(corrected)
  expect(total(takeaway)).toBe(30000)
})

it('adds to an existing line and removes a whole line', () => {
  const changes = [add('coffees', 2), { action: 'remove', name: 'bread' } as const]
  expect(resolveOrder(takeaway, { operation: 'edit', changes }, catalog)).toEqual({
    service: 'Takeaway', items: [{ productId: 'coffee', quantity: 4 }],
  })
})

it('supports independent service changes and clearing the order', () => {
  const service = 'Dine in'
  expect(resolveOrder(takeaway, { operation: 'edit', changes: [], service }, catalog))
    .toEqual({ ...takeaway, service })
  expect(resolveOrder(takeaway, { operation: 'clear' }, catalog)).toEqual({ service: 'Takeaway', items: [] })
})

it.each([['sourdough   LOAVES', 'bread'], ['sandwiches', 'sandwich'], ['Pineapple Cakes', 'pineapple']])(
  'matches the plural %s', (name, id) => {
    const intent: OrderIntent = { operation: 'edit', changes: [add(name)] }
    expect(resolveOrder(empty, intent, catalog)).toEqual(setQuantity(empty, id, 1))
  },
)

it('uses only the supplied menu and refuses ambiguous shorthand', () => {
  const request: OrderIntent = { operation: 'edit', changes: [add('bread')] }
  const garlic = { id: 'garlic', name: 'Garlic Bread', category: 'Bakery', price: 10000 }
  expect(() => resolveOrder(empty, request, [garlic])).toThrow(/not found/)
  expect(() => resolveOrder(empty, request, [...catalog, garlic])).toThrow(/Which item/)
  const named: OrderIntent = { operation: 'edit', changes: [add('Garlic Bread')] }
  expect(resolveOrder(empty, named, [garlic])).toEqual(setQuantity(empty, 'garlic', 1))
})

it('rejects the entire edit when any part fails', () => {
  const before = structuredClone(takeaway)
  const attempt = (name: string, quantity = 1) => () =>
    resolveOrder(before, { operation: 'edit', changes: [add('Pizza'), add(name, quantity)] }, catalog)
  expect(attempt('cake')).toThrow(/Which cake.*Chocolate Cake.*Pineapple Cake/)
  expect(attempt('pastry')).toThrow(/not found/)
  expect(attempt('Margherita Pizza')).toThrow(/one quantity/)
  expect(attempt('coffee', 98)).toThrow(/99/)
  expect(before).toEqual(takeaway)
})

it('rejects unknown current products, missing removals and unsupported commands', () => {
  const remove: OrderIntent = { operation: 'edit', changes: [{ action: 'remove', name: 'bread' }] }
  expect(() => resolveOrder(empty, remove, catalog)).toThrow(/not in/)
  expect(() => resolveOrder(takeaway, remove, [])).toThrow(/left the menu/)
  expect(() => resolveOrder(takeaway, { operation: 'unsupported' }, catalog)).toThrow(BasketError)
})

it.each([-1, 0, 0.5, 100, Infinity])('rejects an add quantity of %s', quantity => {
  const intent: OrderIntent = { operation: 'edit', changes: [add('coffee', quantity)] }
  expect(() => resolveOrder(empty, intent, catalog)).toThrow(BasketError)
  if (quantity !== 0) expect(() => setQuantity(empty, 'coffee', quantity)).toThrow(BasketError)
})

it('shares checkout item validation and allows only unpaid baskets to be empty', () => {
  expect(basketSchema.safeParse(empty).success).toBe(true)
  expect(checkoutSchema.shape.items.safeParse([]).success).toBe(false)
  const line = { productId: 'coffee', quantity: 1 }
  const full = Array.from({ length: 100 }, (_, index) => ({ ...line, productId: String(index) }))
  expect(() => setQuantity({ ...empty, items: full }, 'coffee', 1)).toThrow(BasketError)
  for (const items of [[line, line], [{ ...line, price: 1 }], [{ ...line, quantity: 100 }], [...full, line]]) {
    expect(basketSchema.safeParse({ ...empty, items }).success).toBe(false)
    expect(checkoutSchema.shape.items.safeParse(items).success).toBe(false)
  }
})

it('accepts only named edits, explicit clear and unsupported', () => {
  for (const change of [{ ...add('bread'), price: 5 }, { action: 'remove', name: 'bread', quantity: 1 },
    { action: 'set', name: 'bread' }, add('  '), { action: 'pay' }]) {
    expect(intentSchema.safeParse({ operation: 'edit', changes: [change] }).success).toBe(false)
  }
  expect(intentSchema.safeParse({ operation: 'edit', changes: [] }).success).toBe(false)
  expect(intentSchema.safeParse({ operation: 'clear', pay: true }).success).toBe(false)
})
