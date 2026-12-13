import { z } from 'zod'
import { checkoutSchema, type Product } from './contracts'
import { matchingProducts } from './product-name'

export const basketSchema = z.strictObject({
  service: checkoutSchema.shape.service,
  items: z.union([checkoutSchema.shape.items, z.tuple([])]),
})
export type Basket = z.infer<typeof basketSchema>

const name = z.string().trim().min(1).max(120)
const changeSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.enum(['add', 'set']), name,
    quantity: checkoutSchema.shape.items.element.shape.quantity,
  }),
  z.strictObject({ action: z.literal('remove'), name }),
])
type Change = z.infer<typeof changeSchema>

export const intentSchema = z.discriminatedUnion('operation', [
  z.strictObject({
    operation: z.literal('edit'),
    changes: z.array(changeSchema).max(100),
    service: checkoutSchema.shape.service.optional(),
  }).refine(edit => edit.changes.length > 0 || edit.service !== undefined),
  z.strictObject({ operation: z.literal('clear') }),
  z.strictObject({ operation: z.literal('unsupported') }),
])
export type OrderIntent = z.infer<typeof intentSchema>

export class BasketError extends Error {}

function checkedBasket(basket: Basket) {
  const result = basketSchema.safeParse(basket)
  if (!result.success) throw new BasketError('Review the order items and quantities before trying again.')
  return result.data
}

export function setQuantity(basket: Basket, productId: string, quantity: number): Basket {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
    throw new BasketError('Use a quantity of 1 to 99, or remove the item.')
  }
  const items = [...basket.items]
  const index = items.findIndex(item => item.productId === productId)
  if (quantity > 0) items[index === -1 ? items.length : index] = { productId, quantity }
  else if (index !== -1) items.splice(index, 1)
  return checkedBasket({ service: basket.service, items })
}

function findProduct(name: string, products: Product[]) {
  const matches = matchingProducts(name, products)
  if (matches.length === 0) {
    throw new BasketError('An item was not found on the menu. Try its full name.')
  }
  if (matches.length > 1) {
    const question = /^cakes?$/i.test(name) ? 'Which cake?' : 'Which item?'
    const names = matches.slice(0, 4).map(product => product.name).join(' or ')
    throw new BasketError(`${question} Choose ${names}.`)
  }
  return matches[0]
}

function targetQuantity(change: Change, current: number) {
  if (change.action === 'add') return current + change.quantity
  if (change.action === 'set') return change.quantity
  if (!current) throw new BasketError('That item is not in the current order.')
  return 0
}

function applyChanges(basket: Basket, changes: Change[], products: Product[]) {
  const changed = new Set<string>()
  let target = basket
  for (const change of changes) {
    const { id } = findProduct(change.name, products)
    if (changed.has(id)) throw new BasketError('Give one quantity per item and try again.')
    const current = basket.items.find(item => item.productId === id)?.quantity ?? 0
    target = setQuantity(target, id, targetQuantity(change, current))
    changed.add(id)
  }
  return target
}

export function resolveOrder(basket: Basket, intent: OrderIntent, products: Product[]): Basket {
  const before = checkedBasket(basket)
  if (before.items.some(item => !products.some(product => product.id === item.productId))) {
    throw new BasketError('An item in the order has left the menu. Review the order first.')
  }
  const parsed = intentSchema.safeParse(intent)
  if (!parsed.success) throw new BasketError('Check the item names and quantities and try again.')
  const request = parsed.data
  if (request.operation === 'unsupported') {
    throw new BasketError('Ask to change items, switch service or clear the order. Confirm payment manually.')
  }
  if (request.operation === 'clear') return { service: before.service, items: [] }
  const target = applyChanges(before, request.changes, products)
  return { ...target, service: request.service ?? before.service }
}
